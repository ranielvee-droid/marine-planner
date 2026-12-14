import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { completeChecklistRecord, createChecklistTemplate } from '@/data/repositories/checklists'
import { createLsaItem } from '@/data/repositories/lsaItems'
import { patchSetting } from '@/data/repositories/settings'
import { createShipCertificate, markSurveyWindowDone } from '@/data/repositories/shipCertificates'
import { combineProviders } from '@/features/home/statusProvider'
import { certificatesProvider } from '@/data/certificates/dashboardProvider'
import { initI18n } from '@/i18n'
import { makeTestDb, seedAssignment, seedShip } from '@/test/utils'
import { type ShipDashboardItem, createShipProvider, expiringEntryHref, shipProvider } from './dashboardProvider'
import { getCurrentShip, getCurrentShipId } from './register'

const TODAY = '2026-12-13'
let db: SqlJsDatabase
let shipId: string

beforeEach(async () => {
  db = await makeTestDb()
  await initI18n('en')
  shipId = (await seedAssignment(db)).shipId
})
afterEach(async () => {
  await db.close()
})

const query = () => ({ db, today: TODAY, windowMonths: 3 })

async function seedRegister(id: string) {
  const overdue = await createLsaItem(db, { shipId: id, typeKey: 'liferaft', location: 'Boat deck, port' }, { dues: [{ kind: 'service', intervalMonths: 12, lastDoneDate: '2025-11-13' }] })
  const expired = await createLsaItem(db, { shipId: id, typeKey: 'hand_flare', location: '' }, { dues: [{ kind: 'expiry', mode: 'expiry', expiryDate: '2026-12-03' }] })
  const soon = await createLsaItem(db, { shipId: id, typeKey: 'epirb', location: 'Bridge' }, { dues: [{ kind: 'battery_expiry', mode: 'expiry', expiryDate: '2027-01-22' }] })
  await createLsaItem(db, { shipId: id, typeKey: 'portable_extinguisher', statusOverride: 'out_of_service' }, { dues: [{ kind: 'annual_inspection', intervalMonths: 12, lastDoneDate: '2025-01-01' }] })
  await createLsaItem(db, { shipId: id, typeKey: 'lifejacket', quantity: 20 })
  const cert = await createShipCertificate(db, { shipId: id, typeKey: 'ism_smc', expiryDate: '2027-01-27' })
  const se = await createShipCertificate(db, { shipId: id, typeKey: 'safety_equipment', issueDate: '2023-12-14', expiryDate: '2028-12-13' })
  await markSurveyWindowDone(db, se.id, 2, '2025-12-01')
  const weekly = await createChecklistTemplate(db, { shipId: id, kind: 'lsa', frequency: 'weekly', title: 'Weekly LSA inspection', items: [{ text: 'Look' }] })
  await completeChecklistRecord(db, { templateId: weekly.template.id, performedDate: '2026-12-04', performedBy: 'X', items: [{ templateItemId: weekly.items[0]!.id, result: 'ok' }] })
  const monthly = await createChecklistTemplate(db, { shipId: id, kind: 'ffa', frequency: 'monthly', title: 'Monthly FFA inspection' })
  return { overdue, expired, soon, cert, se, weekly, monthly }
}

describe('shipProvider', () => {
  it('lists the current ship’s overdue and due-soon equipment, certificates, survey windows and checklists', async () => {
    const r = await seedRegister(shipId)
    const overdue = (await shipProvider.overdue(query())) as ShipDashboardItem[]
    expect(overdue.map((i) => [i.title, i.shipSource, i.status, i.daysLeft, i.href])).toEqual([
      ['Liferaft (Boat deck, port): Service', 'equipment', 'overdue', -30, `/ship/equipment/${r.overdue.item.id}`],
      ['Hand flare: Expiry', 'equipment', 'expired', -10, `/ship/equipment/${r.expired.item.id}`],
      ['Weekly LSA inspection', 'checklist', 'overdue', -2, `/ship/checklists/${r.weekly.template.id}`],
    ])
    const soon = (await shipProvider.expiringSoon(query())) as ShipDashboardItem[]
    expect(soon.map((i) => [i.title, i.shipSource, i.status, i.daysLeft])).toEqual([
      ['Monthly FFA inspection', 'checklist', 'never_done', 0],
      ['Safety Equipment: annual survey window', 'survey_window', 'open', 90],
      ['ISM SMC', 'ship_certificate', 'expiring_soon', 45],
      ['EPIRB (Bridge): Battery expiry', 'equipment', 'due_soon', 40],
    ].sort((a, b) => Number(a[3]) - Number(b[3])))
    expect(soon.every((i) => i.source === 'other' && i.id.includes(':'))).toBe(true)
    expect(await shipProvider.tracked!(query())).toBe(5 + 2 + 2)
  })

  it('hides checklists when the setting says so, and follows the current contract to another ship', async () => {
    await seedRegister(shipId)
    await patchSetting(db, 'checklists', { showOnHome: false })
    expect(((await shipProvider.overdue(query())) as ShipDashboardItem[]).some((i) => i.shipSource === 'checklist')).toBe(false)
    expect(((await createShipProvider({ showChecklists: true }).overdue(query())) as ShipDashboardItem[]).some((i) => i.shipSource === 'checklist')).toBe(true)
    const other = await seedShip(db, { name: 'MV New', imo: null })
    expect(await createShipProvider({ shipId: other.id }).tracked!(query())).toBe(0)
    expect(await createShipProvider({ shipId: other.id }).overdue(query())).toEqual([])
    expect(await getCurrentShipId(db)).toBe(shipId)
    expect((await getCurrentShip(db))?.id).toBe(shipId)
  })

  it('without a current contract there is nothing; it combines with the documents provider', async () => {
    const empty = await makeTestDb()
    const q = { db: empty, today: TODAY, windowMonths: 3 }
    expect(await shipProvider.overdue(q)).toEqual([])
    expect(await shipProvider.tracked!(q)).toBe(0)
    await empty.close()
    await seedRegister(shipId)
    const both = combineProviders(certificatesProvider, shipProvider)
    expect((await both.overdue(query())).length).toBe(3)
    expect(await both.tracked!(query())).toBe(9)
  })

  it('maps report entries to routes', () => {
    expect(expiringEntryHref({ source: 'survey', refId: 'c 1' })).toBe('/ship/certificates/c%201')
    expect(expiringEntryHref({ source: 'checklist', refId: 't' })).toBe('/ship/checklists/t')
    expect(expiringEntryHref({ source: 'equipment', refId: 'i' })).toBe('/ship/equipment/i')
  })
})
