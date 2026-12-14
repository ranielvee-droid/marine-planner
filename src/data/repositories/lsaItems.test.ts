import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { makeTestDb, seedShip } from '@/test/utils'
import { addAttachment, listAllAttachments } from './attachments'
import {
  createLsaDue,
  deleteLsaDue,
  deleteServiceLogEntry,
  listLsaDues,
  listServiceLog,
  markLsaDueDone,
  reorderLsaDues,
  requireLsaDue,
  shipToday,
  updateLsaDue,
  updateServiceLogEntry,
} from './lsaDues'
import {
  countLsaItems,
  createLsaItem,
  deleteLsaItem,
  findLsaItemsBySerial,
  getLsaItem,
  getLsaItemWithDues,
  listLsaItems,
  listLsaItemsWithDues,
  listLsaLocations,
  normalizeSerial,
  setLsaItemStatusOverride,
  updateLsaItem,
} from './lsaItems'
import { setSetting } from './settings'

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

describe('lsa items', () => {
  it('create with the preset’s default dues, in one transaction', async () => {
    const { item, dues } = await createLsaItem(db, { shipId, typeKey: 'epirb', location: 'Bridge wing', serialNumber: ' EP-1 ' })
    expect(item).toMatchObject({ category: 'lsa', quantity: 1, statusOverride: 'none', serialNumber: 'EP-1' })
    expect(dues.map((d) => [d.kind, d.mode, d.intervalMonths, d.position])).toEqual([
      ['battery_expiry', 'expiry', null, 0],
      ['hru_expiry', 'interval', 24, 1],
      ['annual_test', 'interval', 12, 2],
      ['shore_maintenance', 'interval', 60, 3],
    ])
    expect(await listLsaDues(db, item.id)).toEqual(dues)
    expect(dues.every((d) => d.shipId === shipId)).toBe(true)
  })

  it('category follows the preset; custom types default to LSA; own dues or none', async () => {
    expect((await createLsaItem(db, { shipId, typeKey: 'eebd', location: 'ER' })).item.category).toBe('ffa')
    await expect(createLsaItem(db, { shipId, typeKey: 'eebd', category: 'lsa' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createLsaItem(db, { shipId, typeKey: 'warp_drive' })).rejects.toThrow(/unknown preset/)
    const custom = await createLsaItem(db, { shipId, customType: 'Rescue sling' }, { dues: [{ kind: 'custom', customLabel: 'Load test', intervalMonths: 12, lastDoneDate: '2026-01-01' }] })
    expect(custom.item.category).toBe('lsa')
    expect(custom.dues[0]).toMatchObject({ kind: 'custom', mode: 'interval', customLabel: 'Load test' })
    expect((await createLsaItem(db, { shipId, typeKey: 'liferaft' }, { dues: 'none' })).dues).toEqual([])
    await expect(createLsaItem(db, { shipId: 'nope', typeKey: 'liferaft' })).rejects.toBeInstanceOf(NotFoundError)
  })

  it('lists LSA before FFA, then by location; with dues; locations; counts', async () => {
    await createLsaItem(db, { shipId, typeKey: 'portable_extinguisher', location: 'Engine room' })
    await createLsaItem(db, { shipId, typeKey: 'lifejacket', location: 'Deck 10', quantity: 4 })
    await createLsaItem(db, { shipId, typeKey: 'lifejacket', location: 'deck 2', quantity: 20 })
    const other = (await seedShip(db, { name: 'MV Other', imo: null })).id
    await createLsaItem(db, { shipId: other, typeKey: 'liferaft', location: 'Aft' })
    expect((await listLsaItems(db, shipId)).map((i) => [i.category, i.location])).toEqual([
      ['lsa', 'deck 2'],
      ['lsa', 'Deck 10'],
      ['ffa', 'Engine room'],
    ])
    expect((await listLsaItems(db, shipId, { category: 'ffa' })).length).toBe(1)
    const withDues = await listLsaItemsWithDues(db, shipId)
    expect(withDues.map((x) => x.dues.length)).toEqual([0, 0, 2])
    expect(await listLsaLocations(db, shipId)).toEqual(['deck 2', 'Deck 10', 'Engine room'])
    expect(await countLsaItems(db, shipId)).toBe(3)
    expect(await countLsaItems(db, other)).toBe(1)
  })

  it('edit: patches, a new preset moves the category, contradictions are refused, override flag', async () => {
    const { item } = await createLsaItem(db, { shipId, typeKey: 'liferaft', location: 'Port', serialNumber: 'A1' })
    const moved = await updateLsaItem(db, item.id, { typeKey: 'scba_cylinder', serialNumber: null, quantity: 3 })
    expect(moved).toMatchObject({ category: 'ffa', serialNumber: null, quantity: 3, location: 'Port' })
    await expect(updateLsaItem(db, item.id, { category: 'lsa' })).rejects.toThrow(/is FFA/)
    expect((await setLsaItemStatusOverride(db, item.id, 'landed_for_service')).statusOverride).toBe('landed_for_service')
    await expect(setLsaItemStatusOverride(db, item.id, 'broken' as never)).rejects.toBeInstanceOf(ValidationError)
    await expect(updateLsaItem(db, 'missing', { location: 'X' })).rejects.toBeInstanceOf(NotFoundError)
    expect(await updateLsaItem(db, item.id, {})).toMatchObject({ id: item.id })
  })

  it('finds a serial however it is typed (Postel)', async () => {
    const { item } = await createLsaItem(db, { shipId, typeKey: 'epirb', serialNumber: 'EP-12 34/a' })
    expect(normalizeSerial(' ep 12-34.A ')).toBe('EP1234A')
    expect((await findLsaItemsBySerial(db, shipId, 'ep1234a')).map((i) => i.id)).toEqual([item.id])
    expect(await findLsaItemsBySerial(db, shipId, '  ')).toEqual([])
    expect(await findLsaItemsBySerial(db, 'other-ship', 'EP1234A')).toEqual([])
  })

  it('delete removes dues, log and photo rows (ids returned); other items untouched', async () => {
    const { item, dues } = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const keep = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    await markLsaDueDone(db, dues[0]?.id ?? '', { date: '2026-12-01', today: '2026-12-13' })
    await addAttachment(db, { id: 'photo1', ownerTable: 'lsa_item', ownerId: item.id, kind: 'photo', fileName: 'photo.jpg' })
    await addAttachment(db, { id: 'photo2', ownerTable: 'lsa_item', ownerId: keep.item.id, kind: 'photo', fileName: 'photo.jpg' })
    expect(await deleteLsaItem(db, item.id)).toEqual({ deleted: true, attachmentIds: ['photo1'] })
    expect(await getLsaItem(db, item.id)).toBeNull()
    expect(await db.query('SELECT COUNT(*) AS n FROM lsa_due WHERE item_id = ?', [item.id])).toEqual([{ n: 0 }])
    expect(await db.query('SELECT COUNT(*) AS n FROM lsa_service_log')).toEqual([{ n: 0 }])
    expect((await listAllAttachments(db)).map((a) => a.id)).toEqual(['photo2'])
    expect(await deleteLsaItem(db, item.id)).toEqual({ deleted: false, attachmentIds: [] })
    expect((await getLsaItemWithDues(db, keep.item.id))?.dues).toHaveLength(2)
  })
})

describe('lsa dues', () => {
  it('add at the end (ship copied from the item), edit, reorder, delete', async () => {
    const { item, dues } = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const extra = await createLsaDue(db, { itemId: item.id, kind: 'custom', customLabel: 'Davit check' })
    expect(extra).toMatchObject({ shipId, position: 2, mode: 'interval' })
    expect((await createLsaDue(db, { itemId: item.id, kind: 'battery_expiry' })).mode).toBe('expiry')
    await expect(createLsaDue(db, { itemId: 'nope', kind: 'service' })).rejects.toBeInstanceOf(NotFoundError)
    expect(await updateLsaDue(db, extra.id, { intervalMonths: 6, lastDoneDate: '2026-10-01', notes: null })).toMatchObject({ intervalMonths: 6, lastDoneDate: '2026-10-01' })
    await expect(updateLsaDue(db, extra.id, { intervalMonths: 0 })).rejects.toBeInstanceOf(ValidationError)
    const all = await listLsaDues(db, item.id)
    const reordered = await reorderLsaDues(db, item.id, [...all].reverse().map((d) => d.id))
    expect(reordered.map((d) => d.id)).toEqual([...all].reverse().map((d) => d.id))
    await expect(reorderLsaDues(db, item.id, [dues[0]?.id ?? ''])).rejects.toThrow(/exactly once/)
    expect(await deleteLsaDue(db, extra.id)).toBe(true)
    expect(await deleteLsaDue(db, extra.id)).toBe(false)
  })

  it('"Mark done" is one call: today’s ship date by default, log kept, override cleared', async () => {
    const { dues } = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const service = dues[0]!
    await updateLsaDue(db, service.id, { lastDoneDate: '2025-12-01', overrideNextDue: '2027-03-01' })
    await setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 600, use24h: true })
    // 20:00 UTC is already tomorrow at UTC+10.
    expect(await shipToday(db, () => new Date('2026-12-13T20:00:00.000Z'))).toBe('2026-12-14')
    const { due, log } = await markLsaDueDone(db, service.id, {}, { now: () => new Date('2026-12-13T20:00:00.000Z') })
    expect(due).toMatchObject({ lastDoneDate: '2026-12-14', overrideNextDue: null })
    expect(log).toMatchObject({ kind: 'service', doneDate: '2026-12-14', dueDateBefore: '2027-03-01', nextDueAfter: '2027-12-14', doneBy: null })
    await markLsaDueDone(db, service.id, { date: '2026-12-14', by: ' Sample Officer ', note: '  ', today: '2026-12-14' })
    const history = await listServiceLog(db, { dueId: service.id })
    expect(history).toHaveLength(2)
    expect(history[0]).toMatchObject({ doneBy: 'Sample Officer', note: null })
    expect(await listServiceLog(db, { itemId: service.itemId })).toHaveLength(2)
    expect(await listServiceLog(db, {})).toEqual([])
  })

  it('refuses a future date, and a fixed-date due without its new expiry', async () => {
    const { dues } = await createLsaItem(db, { shipId, typeKey: 'hand_flare' })
    const expiry = dues[0]!
    await expect(markLsaDueDone(db, expiry.id, { date: '2026-12-10', today: '2026-12-13' })).rejects.toThrow(/newExpiryDate/)
    await expect(markLsaDueDone(db, expiry.id, { date: '2026-12-20', newExpiryDate: '2029-12-01' }, { now: NOW })).rejects.toThrow(/after today/)
    const { due } = await markLsaDueDone(db, expiry.id, { newExpiryDate: '2029-12-01' }, { now: NOW })
    expect(due.expiryDate).toBe('2029-12-01')
    await expect(markLsaDueDone(db, 'missing', {}, { now: NOW })).rejects.toBeInstanceOf(NotFoundError)
    expect(await listServiceLog(db, { dueId: expiry.id })).toHaveLength(1)
  })

  it('a "Mark done" can be corrected afterwards; the due follows only the latest entry', async () => {
    const { dues } = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const service = dues[0]!
    const first = await markLsaDueDone(db, service.id, { date: '2026-06-01', today: '2026-12-13' })
    const second = await markLsaDueDone(db, service.id, { date: '2026-12-13', today: '2026-12-13' })
    const fixed = await updateServiceLogEntry(db, second.log.id, { doneDate: '2026-12-11', doneBy: 'Second Officer' })
    expect(fixed.due.lastDoneDate).toBe('2026-12-11')
    expect(fixed.log).toMatchObject({ doneDate: '2026-12-11', doneBy: 'Second Officer', nextDueAfter: '2027-12-11' })
    const old = await updateServiceLogEntry(db, first.log.id, { doneDate: '2026-05-30', note: 'Typo fixed' })
    expect(old.due.lastDoneDate).toBe('2026-12-11')
    expect(old.log.note).toBe('Typo fixed')
    await expect(updateServiceLogEntry(db, second.log.id, { newExpiryDate: '2030-01-01' })).rejects.toThrow(/fixed-date/)
    await expect(updateServiceLogEntry(db, 'missing', {})).rejects.toBeInstanceOf(NotFoundError)
    expect(await deleteServiceLogEntry(db, first.log.id)).toBe(true)
    expect((await requireLsaDue(db, service.id)).lastDoneDate).toBe('2026-12-11')
  })

  it('a fixed-date correction moves the expiry', async () => {
    const { dues } = await createLsaItem(db, { shipId, typeKey: 'sart' })
    const battery = dues[0]!
    const done = await markLsaDueDone(db, battery.id, { date: '2026-12-01', newExpiryDate: '2031-12-01', today: '2026-12-13' })
    await expect(updateServiceLogEntry(db, done.log.id, { newExpiryDate: '2026-11-01' })).rejects.toThrow(/after the date done/)
    const fixed = await updateServiceLogEntry(db, done.log.id, { newExpiryDate: '2031-11-01' })
    expect(fixed.due.expiryDate).toBe('2031-11-01')
    expect(fixed.log.nextDueAfter).toBe('2031-11-01')
  })
})
