import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { AppError, NotFoundError, ValidationError } from '@/domain/errors'
import { surveyWindows } from '@/domain/shipDue'
import { makeTestDb, seedShip } from '@/test/utils'
import { addAttachment } from './attachments'
import { closeDefect, countOpenDefects, createDefect, deleteDefect, getDefect, listDefects, reopenDefect, updateDefect } from './defects'
import { createLsaItem, deleteLsaItem } from './lsaItems'
import {
  countShipCertificates,
  createShipCertificate,
  deleteShipCertificate,
  getShipCertificate,
  listShipCertificateScans,
  listShipCertificates,
  markSurveyWindowDone,
  parseWindowOverrides,
  setSurveyWindowOverride,
  updateShipCertificate,
} from './shipCertificates'
import { createShip, findShipByImo, updateShip } from './ships'

let db: SqlJsDatabase
let shipId: string

beforeEach(async () => {
  db = await makeTestDb()
  shipId = (await seedShip(db)).id
})
afterEach(async () => {
  await db.close()
})

describe('ship certificates', () => {
  it('create with the preset’s survey arrangement; custom names; soonest expiry first', async () => {
    const se = await createShipCertificate(db, { shipId, typeKey: 'safety_construction', number: 'SC-1', issueDate: '2024-06-15', expiryDate: '2029-06-14' })
    expect(se).toMatchObject({ surveyMode: 'annual_intermediate', intermediateYear: 2, noExpiry: false, windowOverrides: {} })
    const tonnage = await createShipCertificate(db, { shipId, typeKey: 'tonnage' })
    expect(tonnage).toMatchObject({ noExpiry: true, expiryDate: null, surveyMode: 'none', intermediateYear: null })
    const smc = await createShipCertificate(db, { shipId, typeKey: 'ism_smc', expiryDate: '2027-02-01', intermediateYear: 3 })
    expect(smc.intermediateYear).toBeNull()
    const custom = await createShipCertificate(db, { shipId, customName: 'Garbage plan approval', expiryDate: '2028-01-01', surveyMode: 'annual' })
    expect(custom.surveyMode).toBe('annual')
    expect((await listShipCertificates(db, shipId)).map((c) => c.id)).toEqual([smc.id, custom.id, se.id, tonnage.id])
    expect(await countShipCertificates(db, shipId)).toBe(4)
    await expect(createShipCertificate(db, { shipId, typeKey: 'warp_licence' })).rejects.toThrow(/unknown preset/)
    await expect(createShipCertificate(db, { shipId, typeKey: 'mlc', noExpiry: true, expiryDate: '2030-01-01' })).rejects.toThrow(/No expiry/)
    await expect(createShipCertificate(db, { shipId: 'nope', typeKey: 'mlc' })).rejects.toBeInstanceOf(NotFoundError)
  })

  it('update: no-expiry and expiry clear each other; the survey mode keeps the intermediate marker consistent', async () => {
    const c = await createShipCertificate(db, { shipId, typeKey: 'safety_equipment', expiryDate: '2029-06-14' })
    expect(await updateShipCertificate(db, c.id, { noExpiry: true })).toMatchObject({ noExpiry: true, expiryDate: null })
    expect(await updateShipCertificate(db, c.id, { expiryDate: '2030-01-01' })).toMatchObject({ noExpiry: false, expiryDate: '2030-01-01' })
    expect(await updateShipCertificate(db, c.id, { surveyMode: 'annual_intermediate' })).toMatchObject({ intermediateYear: 2 })
    expect(await updateShipCertificate(db, c.id, { intermediateYear: 3 })).toMatchObject({ intermediateYear: 3 })
    expect(await updateShipCertificate(db, c.id, { surveyMode: 'annual' })).toMatchObject({ intermediateYear: null })
    await expect(updateShipCertificate(db, c.id, { intermediateYear: 4 as never })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateShipCertificate(db, 'missing', { number: 'x' })).rejects.toBeInstanceOf(NotFoundError)
  })

  it('window overrides: one window at a time, done dates, bad input refused', async () => {
    const c = await createShipCertificate(db, { shipId, typeKey: 'safety_construction', issueDate: '2024-06-15', expiryDate: '2029-06-14' })
    const a = await setSurveyWindowOverride(db, c.id, 3, { anniversary: '2027-07-01' })
    expect(a.windowOverrides).toEqual({ '3': { anniversary: '2027-07-01' } })
    const b = await markSurveyWindowDone(db, c.id, 3, '2027-06-20')
    expect(b.windowOverrides).toEqual({ '3': { anniversary: '2027-07-01', doneDate: '2027-06-20' } })
    expect(surveyWindows(b, '2027-07-01')[2]).toMatchObject({ status: 'done', anniversary: '2027-07-01' })
    expect((await markSurveyWindowDone(db, c.id, 3, null)).windowOverrides).toEqual({ '3': { anniversary: '2027-07-01' } })
    expect((await setSurveyWindowOverride(db, c.id, 3, null)).windowOverrides).toEqual({})
    expect((await markSurveyWindowDone(db, c.id, 1, '2025-06-01')).windowOverrides).toEqual({ '1': { doneDate: '2025-06-01' } })
    await expect(setSurveyWindowOverride(db, c.id, 0, { opens: '2025-01-01' })).rejects.toBeInstanceOf(ValidationError)
    await expect(setSurveyWindowOverride(db, c.id, 2, { opens: '2026-06-01', closes: '2026-01-01' })).rejects.toThrow(/close after it opens/)
    await expect(setSurveyWindowOverride(db, c.id, 2, { opens: '2026-06-01', extra: 1 } as never)).rejects.toBeInstanceOf(ValidationError)
    await expect(markSurveyWindowDone(db, c.id, 2, '2026-02-30')).rejects.toBeInstanceOf(ValidationError)
  })

  it('reads damaged override JSON without breaking', async () => {
    expect(parseWindowOverrides('not json')).toEqual({})
    expect(parseWindowOverrides('[1,2]')).toEqual({})
    expect(parseWindowOverrides('{"1":{"doneDate":"2026-01-01"},"2":{"opens":"bad"},"x":{},"__proto__":{"doneDate":"2026-01-01"}}')).toEqual({ '1': { doneDate: '2026-01-01' } })
    const c = await createShipCertificate(db, { shipId, typeKey: 'load_line', expiryDate: '2029-01-01' })
    await db.run("UPDATE ship_certificate SET window_overrides_json = '{oops', survey_mode = 'weird', intermediate_year = 7 WHERE id = ?", [c.id])
    expect(await getShipCertificate(db, c.id)).toMatchObject({ windowOverrides: {}, surveyMode: 'none', intermediateYear: null })
  })

  it('delete removes the scans’ rows and returns their ids', async () => {
    const c = await createShipCertificate(db, { shipId, typeKey: 'issc', expiryDate: '2029-01-01' })
    await addAttachment(db, { id: 'scan-front', ownerTable: 'ship_certificate', ownerId: c.id, kind: 'front', fileName: 'front.jpg' })
    expect((await listShipCertificateScans(db, c.id)).map((a) => a.kind)).toEqual(['front'])
    expect(await deleteShipCertificate(db, c.id)).toEqual({ deleted: true, attachmentIds: ['scan-front'] })
    expect(await deleteShipCertificate(db, c.id)).toEqual({ deleted: false, attachmentIds: [] })
  })
})

describe('defects', () => {
  it('open, list open first, close with date and note, reopen, delete', async () => {
    const raft = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const a = await createDefect(db, { shipId, lsaItemId: raft.item.id, openedDate: '2026-12-01', description: 'Painter worn' })
    const b = await createDefect(db, { shipId, openedDate: '2026-12-05', description: 'Ladder rung loose' })
    expect(await countOpenDefects(db, shipId)).toBe(2)
    await expect(closeDefect(db, a.id, { closedDate: '2026-11-30', closingNote: 'Too early' })).rejects.toThrow(/before the date it was opened/)
    await expect(closeDefect(db, a.id, { closedDate: '2026-12-03', closingNote: '  ' })).rejects.toBeInstanceOf(ValidationError)
    const closed = await closeDefect(db, a.id, { closedDate: '2026-12-03', closingNote: 'Painter renewed from spares.' })
    expect(closed).toMatchObject({ closedDate: '2026-12-03', closingNote: 'Painter renewed from spares.' })
    await expect(closeDefect(db, a.id, { closedDate: '2026-12-04', closingNote: 'Again' })).rejects.toMatchObject({ code: 'conflict' })
    expect((await listDefects(db, shipId)).map((d) => d.id)).toEqual([b.id, a.id])
    expect((await listDefects(db, shipId, { status: 'closed' })).map((d) => d.id)).toEqual([a.id])
    expect((await listDefects(db, shipId, { lsaItemId: raft.item.id })).map((d) => d.id)).toEqual([a.id])
    expect(await reopenDefect(db, a.id)).toMatchObject({ closedDate: null, closingNote: null })
    await expect(updateDefect(db, b.id, { openedDate: '2026-12-10', closedDate: '2026-12-09' })).rejects.toThrow(/before the date/)
    expect(await updateDefect(db, b.id, { description: 'Ladder rung bent' })).toMatchObject({ description: 'Ladder rung bent' })
    expect(await deleteDefect(db, b.id)).toEqual({ deleted: true, attachmentIds: [] })
    await expect(closeDefect(db, 'missing', { closedDate: '2026-12-03', closingNote: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    expect(AppError).toBeDefined()
  })

  it('links must be on the same ship; deleting the equipment keeps the defect', async () => {
    const other = (await seedShip(db, { name: 'MV Other', imo: null })).id
    const foreign = await createLsaItem(db, { shipId: other, typeKey: 'liferaft' })
    await expect(createDefect(db, { shipId, lsaItemId: foreign.item.id, openedDate: '2026-12-01', description: 'X' })).rejects.toThrow(/another ship/)
    await expect(createDefect(db, { shipId, checklistRecordItemId: 'nope', openedDate: '2026-12-01', description: 'X' })).rejects.toThrow(/no such checklist line/)
    const mine = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const d = await createDefect(db, { shipId, lsaItemId: mine.item.id, openedDate: '2026-12-01', description: 'X' })
    await deleteLsaItem(db, mine.item.id)
    expect((await getDefect(db, d.id))?.lsaItemId).toBeNull()
  })
})

describe('ships: IMO pasted with its prefix (Postel)', () => {
  it('stores and finds the seven digits', async () => {
    const ship = await createShip(db, { name: 'MV Pasted', imo: 'IMO 9074729' })
    expect(ship.imo).toBe('9074729')
    expect((await updateShip(db, ship.id, { imo: 'imo:9074729' })).imo).toBe('9074729')
    expect((await findShipByImo(db, 'IMO9074729'))?.id).toBeDefined()
    expect((await updateShip(db, ship.id, { imo: ' 12AB ' })).imo).toBe('12AB')
  })
})
