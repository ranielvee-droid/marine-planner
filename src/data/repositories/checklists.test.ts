import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { allOkAnswers, setAnswer } from '@/domain/checklistRun'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { makeTestDb, seedShip } from '@/test/utils'
import {
  addChecklistTemplateItem,
  clearChecklistDraft,
  completeChecklistRecord,
  createChecklistTemplate,
  deleteChecklistRecord,
  deleteChecklistTemplate,
  deleteChecklistTemplateItem,
  ensureDefaultChecklistTemplates,
  getChecklistRecord,
  getLastChecklistRecord,
  listChecklistDrafts,
  listChecklistRecords,
  listChecklistTemplateItems,
  listChecklistTemplates,
  listChecklistTemplatesWithLastRecord,
  loadChecklistDraft,
  loadDefaultChecklistTemplates,
  moveChecklistTemplateItem,
  reorderChecklistTemplateItems,
  reorderChecklistTemplates,
  runChecklist,
  saveChecklistDraft,
  updateChecklistRecord,
  updateChecklistTemplate,
  updateChecklistTemplateItem,
} from './checklists'
import { listDefects } from './defects'
import { createLsaItem } from './lsaItems'
import { addAttachment } from './attachments'

let db: SqlJsDatabase
let shipId: string

beforeEach(async () => {
  db = await makeTestDb()
  shipId = (await seedShip(db)).id
})
afterEach(async () => {
  await db.close()
})

async function template(lines = ['Check A', 'Check B', 'Check C']) {
  return createChecklistTemplate(db, { shipId, kind: 'lsa', frequency: 'weekly', title: 'My weekly', items: lines.map((text) => ({ text })) })
}

describe('templates', () => {
  it('defaults: created on first use only, then "Load defaults" adds the missing and can reset', async () => {
    const first = await ensureDefaultChecklistTemplates(db, shipId)
    expect(first.map((t) => t.presetKey)).toEqual(['lsa_weekly', 'lsa_monthly', 'ffa_weekly', 'ffa_monthly'])
    expect(await ensureDefaultChecklistTemplates(db, shipId)).toHaveLength(4)
    const weekly = first[0]!
    const lines = await listChecklistTemplateItems(db, weekly.id)
    expect(lines.length).toBe(10)
    expect(lines[0]?.section).toBe('Survival craft and launching')
    await deleteChecklistTemplate(db, first[3]!.id)
    await updateChecklistTemplateItem(db, lines[0]!.id, { text: 'Edited by the ship' })
    const loaded = await loadDefaultChecklistTemplates(db, shipId)
    expect(loaded.created.map((c) => c.template.presetKey)).toEqual(['ffa_monthly'])
    expect(loaded.skipped).toEqual(['lsa_weekly', 'lsa_monthly', 'ffa_weekly'])
    expect((await listChecklistTemplateItems(db, weekly.id))[0]?.text).toBe('Edited by the ship')
    const reset = await loadDefaultChecklistTemplates(db, shipId, { keys: ['lsa_weekly'], resetExisting: true })
    expect(reset.reset[0]?.items[0]?.text).toMatch(/^Walk round every survival craft/)
    await expect(loadDefaultChecklistTemplates(db, shipId, { keys: ['nope' as never] })).rejects.toBeInstanceOf(ValidationError)
  })

  it('defaults are created in the user’s language when a translation exists', async () => {
    const t = (key: string): string => (key.endsWith('lsa_weekly.title') ? 'Lingguhang LSA' : key)
    const [weekly] = await ensureDefaultChecklistTemplates(db, shipId, { t })
    expect(weekly?.title).toBe('Lingguhang LSA')
    expect((await listChecklistTemplateItems(db, weekly!.id))[1]?.text).toMatch(/lifeboat engines/)
  })

  it('CRUD and reorder of templates and lines, with sections', async () => {
    const { template: t, items } = await template()
    expect(items.map((i) => [i.position, i.text])).toEqual([
      [0, 'Check A'],
      [1, 'Check B'],
      [2, 'Check C'],
    ])
    const inserted = await addChecklistTemplateItem(db, { templateId: t.id, text: 'Check first', position: 0, section: '  Deck  ', linkedTypeKey: 'liferaft' })
    expect(inserted).toMatchObject({ position: 0, section: 'Deck', linkedTypeKey: 'liferaft', shipId })
    await expect(addChecklistTemplateItem(db, { templateId: t.id, text: 'X', linkedTypeKey: 'hovercraft' })).rejects.toThrow(/unknown equipment/)
    await expect(addChecklistTemplateItem(db, { templateId: t.id, text: '   ' })).rejects.toBeInstanceOf(ValidationError)
    expect((await listChecklistTemplateItems(db, t.id)).map((i) => i.text)).toEqual(['Check first', 'Check A', 'Check B', 'Check C'])
    expect((await moveChecklistTemplateItem(db, inserted.id, 99)).map((i) => i.text)).toEqual(['Check A', 'Check B', 'Check C', 'Check first'])
    const ids = (await listChecklistTemplateItems(db, t.id)).map((i) => i.id)
    expect((await reorderChecklistTemplateItems(db, t.id, [...ids].reverse())).map((i) => i.position)).toEqual([0, 1, 2, 3])
    await expect(reorderChecklistTemplateItems(db, t.id, ids.slice(1))).rejects.toThrow(/exactly once/)
    expect((await updateChecklistTemplateItem(db, inserted.id, { section: '' })).section).toBeNull()
    await expect(updateChecklistTemplateItem(db, 'missing', { text: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    expect(await deleteChecklistTemplateItem(db, ids[0]!)).toBe(true)
    expect((await listChecklistTemplateItems(db, t.id)).map((i) => i.position)).toEqual([0, 1, 2])
    expect(await deleteChecklistTemplateItem(db, 'missing')).toBe(false)
    expect(await updateChecklistTemplate(db, t.id, { title: 'Renamed', frequency: 'monthly' })).toMatchObject({ title: 'Renamed', frequency: 'monthly' })
    const other = await createChecklistTemplate(db, { shipId, kind: 'ffa', frequency: 'monthly', title: 'Second' })
    expect((await reorderChecklistTemplates(db, shipId, [other.template.id, t.id])).map((x) => x.title)).toEqual(['Second', 'Renamed'])
    await expect(createChecklistTemplate(db, { shipId: 'nope', kind: 'lsa', frequency: 'weekly', title: 'X' })).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe('records', () => {
  it('complete in one transaction: snapshot text, results, and a defect per "Defect" line', async () => {
    const { template: t, items } = await template()
    const raft = await createLsaItem(db, { shipId, typeKey: 'liferaft', location: 'Port' })
    const saved = await completeChecklistRecord(db, {
      templateId: t.id,
      performedDate: '2026-12-13',
      performedTime: '09:30',
      zoneOffsetMinutes: 480,
      performedBy: 'Sample Officer',
      items: [
        { templateItemId: items[0]!.id, result: 'ok' },
        { templateItemId: items[1]!.id, result: 'defect', note: 'Painter worn', lsaItemId: raft.item.id },
        { templateItemId: items[2]!.id, result: 'na' },
        { text: 'Extra line added on the day', result: 'defect', defectDescription: 'Ladder rung loose' },
      ],
    })
    expect(saved.record).toMatchObject({ templateTitle: 'My weekly', kind: 'lsa', frequency: 'weekly', zoneOffsetMinutes: 480, performedTime: '09:30' })
    expect(saved.items.map((i) => [i.text, i.result])).toEqual([
      ['Check A', 'ok'],
      ['Check B', 'defect'],
      ['Check C', 'na'],
      ['Extra line added on the day', 'defect'],
    ])
    expect(saved.defects.map((d) => [d.description, d.lsaItemId, d.openedDate, d.closedDate])).toEqual([
      ['Painter worn', raft.item.id, '2026-12-13', null],
      ['Ladder rung loose', null, '2026-12-13', null],
    ])
    expect(await listDefects(db, shipId, { status: 'open' })).toHaveLength(2)
    // Editing the template later never changes the record.
    await updateChecklistTemplateItem(db, items[0]!.id, { text: 'Changed' })
    await updateChecklistTemplate(db, t.id, { title: 'Renamed' })
    const again = await getChecklistRecord(db, saved.record.id)
    expect(again?.items[0]?.text).toBe('Check A')
    expect(again?.record.templateTitle).toBe('My weekly')
    expect(again?.defects).toHaveLength(2)
  })

  it('is all or nothing: a bad line leaves no record and no defect', async () => {
    const { template: t, items } = await template()
    const other = await template(['Other'])
    const base = { templateId: t.id, performedDate: '2026-12-13', performedBy: 'X' }
    await expect(completeChecklistRecord(db, { ...base, items: [{ templateItemId: other.items[0]!.id, result: 'ok' }] })).rejects.toThrow(/not a line of this checklist/)
    await expect(completeChecklistRecord(db, { ...base, items: [{ templateItemId: items[0]!.id, result: 'ok' }, { templateItemId: items[0]!.id, result: 'na' }] })).rejects.toThrow(/answered twice/)
    await expect(completeChecklistRecord(db, { ...base, items: [{ templateItemId: items[0]!.id, result: 'ok', lsaItemId: 'x' }] })).rejects.toThrow(/only go with a "Defect"/)
    await expect(completeChecklistRecord(db, { ...base, items: [{ templateItemId: items[0]!.id, result: 'defect', lsaItemId: 'missing' }] })).rejects.toThrow(/no such equipment/)
    await expect(completeChecklistRecord(db, { ...base, items: [] })).rejects.toBeInstanceOf(ValidationError)
    await expect(completeChecklistRecord(db, { ...base, performedBy: '  ', items: [{ templateItemId: items[0]!.id, result: 'ok' }] })).rejects.toBeInstanceOf(ValidationError)
    await expect(completeChecklistRecord(db, { ...base, performedTime: '25:00', items: [{ templateItemId: items[0]!.id, result: 'ok' }] })).rejects.toBeInstanceOf(ValidationError)
    expect(await db.query('SELECT (SELECT COUNT(*) FROM checklist_record) + (SELECT COUNT(*) FROM checklist_record_item) + (SELECT COUNT(*) FROM defect) AS n')).toEqual([{ n: 0 }])
  })

  it('equipment on another ship cannot be linked to a defect', async () => {
    const { template: t, items } = await template()
    const otherShip = (await seedShip(db, { name: 'MV Other', imo: null })).id
    const foreign = await createLsaItem(db, { shipId: otherShip, typeKey: 'liferaft' })
    await expect(
      completeChecklistRecord(db, { templateId: t.id, performedDate: '2026-12-13', performedBy: 'X', items: [{ templateItemId: items[0]!.id, result: 'defect', lsaItemId: foreign.item.id }] }),
    ).rejects.toThrow(/another ship/)
  })

  it('"Run the weekly check" in one call: all OK except the exceptions, today’s ship date and time', async () => {
    const { template: t, items } = await template()
    const now = () => new Date('2026-12-13T23:30:00.000Z')
    const run = await runChecklist(db, t.id, { performedBy: 'Sample Officer', exceptions: [{ templateItemId: items[2]!.id, result: 'defect', note: 'Light out' }] }, { now })
    expect(run.record).toMatchObject({ performedDate: '2026-12-13', performedTime: '23:30', zoneOffsetMinutes: 0 })
    expect(run.items.map((i) => i.result)).toEqual(['ok', 'ok', 'defect'])
    expect(run.defects[0]?.description).toBe('Light out')
    await expect(runChecklist(db, t.id, { performedBy: 'X', exceptions: [{ templateItemId: 'nope', result: 'na' }] }, { now })).rejects.toThrow(/not a line/)
  })

  it('lists newest first, finds the last record per template, edits the header, deletes keeping defects', async () => {
    const { template: t, items } = await template()
    const answer = (date: string, result: 'ok' | 'defect') =>
      completeChecklistRecord(db, { templateId: t.id, performedDate: date, performedBy: 'X', items: [{ templateItemId: items[0]!.id, result }] })
    await answer('2026-12-01', 'ok')
    const latest = await answer('2026-12-08', 'defect')
    await answer('2026-11-24', 'ok')
    expect((await listChecklistRecords(db, shipId)).map((r) => r.performedDate)).toEqual(['2026-12-08', '2026-12-01', '2026-11-24'])
    expect((await listChecklistRecords(db, shipId, { from: '2026-12-01', to: '2026-12-05' })).length).toBe(1)
    expect((await getLastChecklistRecord(db, t.id))?.id).toBe(latest.record.id)
    expect((await listChecklistTemplatesWithLastRecord(db, shipId))[0]?.lastRecord?.performedDate).toBe('2026-12-08')
    expect(await updateChecklistRecord(db, latest.record.id, { performedBy: 'Chief Officer', notes: 'Checked again' })).toMatchObject({ performedBy: 'Chief Officer', notes: 'Checked again' })
    await expect(updateChecklistRecord(db, 'missing', { notes: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    await addAttachment(db, { id: 'line-photo', ownerTable: 'checklist_record_item', ownerId: latest.items[0]!.id, kind: 'photo', fileName: 'photo.jpg' })
    expect(await deleteChecklistRecord(db, latest.record.id)).toEqual({ deleted: true, attachmentIds: ['line-photo'] })
    const defects = await listDefects(db, shipId)
    expect(defects).toHaveLength(1)
    expect(defects[0]?.checklistRecordItemId).toBeNull()
    // Deleting the template keeps the records and their snapshot.
    await deleteChecklistTemplate(db, t.id)
    expect((await listChecklistRecords(db, shipId)).every((r) => r.templateId === null && r.templateTitle === 'My weekly')).toBe(true)
  })
})

describe('drafts (resume a started checklist)', () => {
  it('saves, lists and resumes a draft; saving the record or deleting the template clears it', async () => {
    const { template: t, items } = await template()
    const answers = setAnswer(allOkAnswers(items), 1, { result: 'defect', note: 'Seal broken' })
    await saveChecklistDraft(db, { templateId: t.id, performedBy: 'Sample Officer', answers, startedAt: '2026-12-13T08:00:00.000Z' })
    expect((await loadChecklistDraft(db, t.id))?.answers[1]).toMatchObject({ result: 'defect', note: 'Seal broken' })
    expect((await listChecklistDrafts(db, shipId)).map((d) => d.templateId)).toEqual([t.id])
    await expect(saveChecklistDraft(db, { templateId: 'missing', answers: [], startedAt: '2026-12-13T08:00:00.000Z' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(saveChecklistDraft(db, { templateId: t.id, answers: [], startedAt: 'yesterday' })).rejects.toBeInstanceOf(ValidationError)
    await runChecklist(db, t.id, { performedBy: 'X' }, { now: () => new Date('2026-12-13T08:00:00.000Z') })
    expect(await loadChecklistDraft(db, t.id)).toBeNull()
    await saveChecklistDraft(db, { templateId: t.id, answers, startedAt: '2026-12-13T08:00:00.000Z' })
    await clearChecklistDraft(db, t.id)
    expect(await loadChecklistDraft(db, t.id)).toBeNull()
    await saveChecklistDraft(db, { templateId: t.id, answers, startedAt: '2026-12-13T08:00:00.000Z' })
    await deleteChecklistTemplate(db, t.id)
    expect(await db.query("SELECT COUNT(*) AS n FROM app_setting WHERE key LIKE 'draft.checklist.%'")).toEqual([{ n: 0 }])
    expect(await listChecklistTemplates(db, shipId)).toEqual([])
  })
})
