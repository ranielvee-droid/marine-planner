// Adversarial cases for the Phase 3 (ship register) repositories: races, hostile strings, tampered
// rows, cross-ship links, cascades on ship delete, and a backup/restore round trip of every new table.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackup, restoreBackup } from '@/data/backup'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { makeTestDb, seedShip } from '@/test/utils'
import { addAttachment } from './attachments'
import { addChecklistTemplateItem, completeChecklistRecord, ensureDefaultChecklistTemplates, listChecklistTemplateItems, listChecklistTemplates, runChecklist } from './checklists'
import { closeDefect, createDefect, listDefects } from './defects'
import { listServiceLog, markLsaDueDone } from './lsaDues'
import { createLsaItem, getLsaItem, listLsaItemsWithDues } from './lsaItems'
import { createShipCertificate, getShipCertificate, markSurveyWindowDone } from './shipCertificates'
import { deleteShip } from './ships'

let db: SqlJsDatabase
let shipId: string
const NOW = () => new Date('2026-12-13T08:00:00.000Z')

beforeEach(async () => {
  db = await makeTestDb()
  shipId = (await seedShip(db)).id
})
afterEach(async () => {
  await db.close()
})

async function fullRegister(id: string, tag = 'a') {
  const raft = await createLsaItem(db, { shipId: id, typeKey: 'liferaft', location: 'Port', serialNumber: 'LR-1' })
  await markLsaDueDone(db, raft.dues[0]!.id, { date: '2026-12-01', today: '2026-12-13' })
  const [weekly] = await ensureDefaultChecklistTemplates(db, id)
  const lines = await listChecklistTemplateItems(db, weekly!.id)
  const record = await runChecklist(db, weekly!.id, { performedBy: 'X', exceptions: [{ templateItemId: lines[0]!.id, result: 'defect', lsaItemId: raft.item.id }] }, { now: NOW })
  await closeDefect(db, record.defects[0]!.id, { closedDate: '2026-12-13', closingNote: 'Fixed' })
  await createDefect(db, { shipId: id, openedDate: '2026-12-13', description: 'Open one' })
  const cert = await createShipCertificate(db, { shipId: id, typeKey: 'safety_equipment', issueDate: '2024-06-15', expiryDate: '2029-06-14' })
  await markSurveyWindowDone(db, cert.id, 1, '2025-06-01')
  await addAttachment(db, { id: `raft-photo-${tag}`, ownerTable: 'lsa_item', ownerId: raft.item.id, kind: 'photo', fileName: 'photo.jpg' })
  await addAttachment(db, { id: `cert-scan-${tag}`, ownerTable: 'ship_certificate', ownerId: cert.id, kind: 'front', fileName: 'front.jpg' })
  await addAttachment(db, { id: `line-photo-${tag}`, ownerTable: 'checklist_record_item', ownerId: record.items[0]!.id, kind: 'photo', fileName: 'photo.jpg' })
  return { raft, weekly: weekly!, record, cert }
}

const counts = async (): Promise<Record<string, number>> => {
  const out: Record<string, number> = {}
  for (const t of ['lsa_item', 'lsa_due', 'lsa_service_log', 'checklist_template', 'checklist_template_item', 'checklist_record', 'checklist_record_item', 'defect', 'ship_certificate', 'attachment']) {
    out[t] = Number((await db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))[0]?.n ?? 0)
  }
  return out
}

describe('races', () => {
  it('racing "first use" creates the four defaults once', async () => {
    await Promise.all(Array.from({ length: 5 }, () => ensureDefaultChecklistTemplates(db, shipId)))
    expect(await listChecklistTemplates(db, shipId)).toHaveLength(4)
  })

  it('racing line inserts keep positions unique and gap-free', async () => {
    const [t] = await ensureDefaultChecklistTemplates(db, shipId)
    await Promise.all(Array.from({ length: 6 }, (_, i) => addChecklistTemplateItem(db, { templateId: t!.id, text: `Added ${i}`, position: 0 })))
    const lines = await listChecklistTemplateItems(db, t!.id)
    expect(lines.map((l) => l.position)).toEqual(lines.map((_, i) => i))
  })

  it('racing "Mark done" calls each leave a log entry; the due ends on one of the dates', async () => {
    const { dues } = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const dates = ['2026-12-01', '2026-12-05', '2026-12-09']
    await Promise.all(dates.map((date) => markLsaDueDone(db, dues[0]!.id, { date, today: '2026-12-13' })))
    expect(await listServiceLog(db, { dueId: dues[0]!.id })).toHaveLength(3)
    const [row] = await db.query<{ last_done_date: string }>('SELECT last_done_date FROM lsa_due WHERE id = ?', [dues[0]!.id])
    expect(dates).toContain(row?.last_done_date)
  })

  it('two closes of one defect: one wins, the other is a conflict', async () => {
    const d = await createDefect(db, { shipId, openedDate: '2026-12-01', description: 'X' })
    const results = await Promise.allSettled([closeDefect(db, d.id, { closedDate: '2026-12-02', closingNote: 'A' }), closeDefect(db, d.id, { closedDate: '2026-12-03', closingNote: 'B' })])
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
  })
})

describe('hostile input', () => {
  it('stores SQL-looking, unicode and RTL text verbatim', async () => {
    const nasty = "'); DROP TABLE lsa_item; -- ñ 漢 ‮abc"
    const { item } = await createLsaItem(db, { shipId, customType: nasty, location: nasty, notes: nasty })
    expect(await getLsaItem(db, item.id)).toMatchObject({ customType: nasty, location: nasty, notes: nasty })
    const cert = await createShipCertificate(db, { shipId, customName: nasty, number: nasty })
    expect((await getShipCertificate(db, cert.id))?.customName).toBe(nasty)
  })

  it('rejects prototype-pollution keys and oversize values', async () => {
    await expect(createLsaItem(db, { shipId, typeKey: '__proto__' })).rejects.toThrow()
    await expect(createLsaItem(db, { shipId, customType: 'x'.repeat(201) })).rejects.toThrow()
    await expect(createLsaItem(db, { shipId, typeKey: 'lifejacket', quantity: -1 })).rejects.toThrow()
    await expect(createLsaItem(db, { shipId, typeKey: 'lifejacket', quantity: 1.5 })).rejects.toThrow()
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

describe('tampered stored rows', () => {
  it('unknown enum values read as safe defaults', async () => {
    const { item, dues } = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    await db.run("UPDATE lsa_item SET category = 'xyz', status_override = 'exploded', quantity = -5 WHERE id = ?", [item.id])
    await db.run("UPDATE lsa_due SET kind = 'warp', mode = 'never', interval_months = 'abc' WHERE id = ?", [dues[0]!.id])
    const [read] = await listLsaItemsWithDues(db, shipId)
    expect(read?.item).toMatchObject({ category: 'lsa', statusOverride: 'none', quantity: 0 })
    expect(read?.dues[0]).toMatchObject({ kind: 'custom', mode: 'interval', intervalMonths: null })
  })
})

describe('integrity', () => {
  it('a due, a log entry or a checklist line can never point at a parent on another ship', async () => {
    const other = (await seedShip(db, { name: 'MV Other', imo: null })).id
    const { item, dues } = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    await expect(db.run("INSERT INTO lsa_due (id, ship_id, item_id, kind, created_at, updated_at) VALUES ('x', ?, ?, 'service', 't', 't')", [other, item.id])).rejects.toThrow(/FOREIGN KEY/)
    await expect(
      db.run("INSERT INTO lsa_service_log (id, ship_id, item_id, due_id, kind, done_date, created_at) VALUES ('y', ?, ?, ?, 'service', '2026-12-01', 't')", [other, item.id, dues[0]!.id]),
    ).rejects.toThrow(/FOREIGN KEY/)
    const [t] = await ensureDefaultChecklistTemplates(db, shipId)
    await expect(db.run("INSERT INTO checklist_template_item (id, ship_id, template_id, created_at, updated_at) VALUES ('z', ?, ?, 't', 't')", [other, t!.id])).rejects.toThrow(/FOREIGN KEY/)
  })

  it('deleting a ship takes its whole register and the attachment rows with it; other ships keep theirs', async () => {
    const other = (await seedShip(db, { name: 'MV Other', imo: null })).id
    await fullRegister(shipId)
    await fullRegister(other, 'b')
    const before = await counts()
    expect(await deleteShip(db, shipId)).toBe(true)
    const after = await counts()
    for (const [table, n] of Object.entries(before)) expect(after[table]).toBe(n / 2)
  })

  it('completing a record with a dangling link rolls back everything', async () => {
    const [t] = await ensureDefaultChecklistTemplates(db, shipId)
    const lines = await listChecklistTemplateItems(db, t!.id)
    const before = await counts()
    await expect(
      completeChecklistRecord(db, { templateId: t!.id, performedDate: '2026-12-13', performedBy: 'X', items: [{ templateItemId: lines[0]!.id, result: 'defect', lsaItemId: 'ghost' }] }),
    ).rejects.toThrow()
    expect(await counts()).toEqual(before)
  })
})

describe('backup round trip', () => {
  it('every new table survives createBackup → restoreBackup unchanged', async () => {
    await fullRegister(shipId)
    const dump = async () => {
      const out: Record<string, unknown[]> = {}
      for (const t of ['lsa_item', 'lsa_due', 'lsa_service_log', 'checklist_template', 'checklist_template_item', 'checklist_record', 'checklist_record_item', 'defect', 'ship_certificate']) {
        out[t] = await db.query(`SELECT * FROM ${t} ORDER BY id`)
      }
      return out
    }
    const original = await dump()
    const backup = await createBackup(db, { kind: 'manual', appVersion: '0.3.0', device: { id: 'd', name: 'n' } })
    expect(backup.manifest.counts).toMatchObject({ lsa_item: 1, lsa_due: 2, lsa_service_log: 1, checklist_template: 4, checklist_record: 1, defect: 2, ship_certificate: 1 })
    await deleteShip(db, shipId)
    expect((await dump()).lsa_item).toEqual([])
    await restoreBackup(db, backup.bytes)
    expect(await dump()).toEqual(original)
    expect((await listDefects(db, shipId, { status: 'open' })).length).toBe(1)
  })
})
