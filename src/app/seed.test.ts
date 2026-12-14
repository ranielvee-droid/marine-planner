import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryAttachmentStore } from '@/data/attachments/store'
import { findOrphans, verifyAttachmentFile } from '@/data/attachments/service'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import {
  getAllSettings,
  getCurrentAssignment,
  getFirstPerson,
  getPersonProfile,
  listAllAttachments,
  listBankAccounts,
  listCertificates,
  listEmployers,
  listHomeLeavePlans,
  listNextOfKin,
  listSeaServiceEntries,
} from '@/data/repositories'
import { certificateStatus, documentsForNextContract } from '@/domain/expiry'
import { checklistDue, itemStatus, shipCertificateStatus, surveyWindows } from '@/domain/shipDue'
import { loadCurrentShipRegister } from '@/data/ship/register'
import { makeTestDb } from '@/test/utils'
import { DEMO_BANK_ACCOUNT_NUMBER, seedDemo } from './seed'

const NOW = '2026-12-13T08:00:00.000Z'
const TODAY = '2026-12-13'
let db: SqlJsDatabase
let files: MemoryAttachmentStore

beforeEach(async () => {
  db = await makeTestDb()
  files = new MemoryAttachmentStore()
  expect(await seedDemo(db, () => NOW, { attachmentStore: files })).toEqual({ seeded: true })
})
afterEach(async () => {
  await db.close()
})

describe('demo seed (Phase 2)', () => {
  it('creates the fictional profile, contacts, employers and bank account', async () => {
    const person = await getFirstPerson(db)
    const id = person?.id ?? ''
    expect(person?.fullName).toBe('Sample Officer')
    expect(await getPersonProfile(db, id)).toMatchObject({ nationality: 'Filipino', crewId: 'CREW-000000', shoeSize: '42' })
    expect(await listNextOfKin(db, id)).toHaveLength(1)
    expect((await listEmployers(db, id)).map((e) => e.kind).sort()).toEqual(['agency', 'principal'])
    expect((await listBankAccounts(db, id))[0]?.accountNumber).toBe(DEMO_BANK_ACCOUNT_NUMBER)
    expect(await listSeaServiceEntries(db, id)).toHaveLength(2)
    const contract = await getCurrentAssignment(db, id)
    expect((await listHomeLeavePlans(db, id))[0]?.assignmentId).toBe(contract?.id)
    expect((await getAllSettings(db)).seaService.targetMonths).toBe(12)
  })

  it('covers every category and status the screens need', async () => {
    const id = (await getFirstPerson(db))?.id ?? ''
    const all = await listCertificates(db, id, { includeSuperseded: true })
    const current = all.filter((c) => !c.supersededById)
    expect(all.length).toBe(15)
    expect(current.length).toBe(14)
    expect(new Set(current.map((c) => c.category))).toEqual(new Set(['identity', 'competency', 'stcw', 'medical', 'company']))
    const alerts = (await getAllSettings(db)).alerts
    const statuses = current.map((c) => certificateStatus(c, TODAY, alerts).status)
    expect(statuses.filter((s) => s === 'expired')).toHaveLength(1)
    expect(statuses.filter((s) => s === 'expiring_soon')).toHaveLength(2)
    expect(statuses.filter((s) => s === 'no_expiry')).toHaveLength(1)
    expect(current.filter((c) => c.workflow === 'in_renewal')).toHaveLength(1)
    expect(all.filter((c) => c.supersededById)).toHaveLength(1)
    // The passport is valid today but fails the next-contract check under the 6-month rule.
    const contract = await getCurrentAssignment(db, id)
    const issues = documentsForNextContract(current, contract?.plannedSignOffDate ?? '', { today: TODAY })
    expect(issues.find((i) => i.certificate.typeKey === 'passport')?.reason).toBe('six_month_rule')
    const passport = current.find((c) => c.typeKey === 'passport')
    expect(passport && certificateStatus(passport, TODAY, alerts).status).toBe('valid')
  })

  it('writes placeholder scans whose files match their rows, with no orphans', async () => {
    const rows = await listAllAttachments(db)
    expect(rows.filter((r) => r.ownerTable === 'certificate')).toHaveLength(4)
    expect(rows.filter((r) => r.ownerTable === 'person' && r.kind === 'photo')).toHaveLength(1)
    for (const row of rows) expect(await verifyAttachmentFile(db, files, row.id)).toBe(true)
    expect(await findOrphans(db, files)).toEqual({ rowsWithoutOwner: [], filesWithoutRow: [], rowsWithoutFile: [] })
    expect(rows.every((r) => r.mime === 'image/png')).toBe(true)
  })

  it('never uses real-looking personal data', async () => {
    const dump = JSON.stringify(await db.query('SELECT * FROM certificate')) + JSON.stringify(await db.query('SELECT * FROM person_profile'))
    expect(dump).not.toMatch(/@(?!example\.com)/)
    expect(dump).toContain('P0000000A')
  })

  it('is idempotent', async () => {
    expect(await seedDemo(db, () => NOW, { attachmentStore: files })).toEqual({ seeded: false })
    expect((await listAllAttachments(db)).length).toBe(files.files.size)
  })
})

describe('demo seed (Phase 3: the ship register)', () => {
  it('has about 25 items covering every status, on the demo ship only', async () => {
    const register = await loadCurrentShipRegister(db)
    expect(register?.ship.name).toBe('MV Example Carrier')
    const items = register!.items
    expect(items.length).toBeGreaterThanOrEqual(25)
    const alerts = (await getAllSettings(db)).alerts
    const statusOf = (type: string, location?: string) => {
      const found = items.find((i) => i.item.typeKey === type && (!location || i.item.location === location))
      return found ? itemStatus(found.item, found.dues, TODAY, alerts) : null
    }
    expect(statusOf('liferaft', 'Boat deck, port')?.status).toBe('overdue')
    expect(statusOf('hand_flare')?.status).toBe('expired')
    expect(statusOf('epirb')?.worst?.due.kind).toBe('battery_expiry')
    expect(statusOf('epirb')?.status).toBe('due_soon')
    expect(statusOf('davit_falls')?.worst).toMatchObject({ due: { kind: 'end_for_end' }, status: { status: 'due_soon' } })
    expect(items.filter((i) => i.item.statusOverride === 'out_of_service').map((i) => i.item.typeKey)).toEqual(['portable_extinguisher'])
    expect(statusOf('lifejacket')?.status).toBe('no_date')
    expect(new Set(items.map((i) => itemStatus(i.item, i.dues, TODAY, alerts).status))).toEqual(new Set(['overdue', 'expired', 'due_soon', 'ok', 'no_date']))
    expect(JSON.stringify(items)).not.toMatch(/@/)
  })

  it('has the four default checklists with past records, 2 defects (one still open)', async () => {
    const register = (await loadCurrentShipRegister(db))!
    expect(register.checklists.map((c) => c.template.presetKey)).toEqual(['lsa_weekly', 'lsa_monthly', 'ffa_weekly', 'ffa_monthly'])
    expect(register.checklists.every((c) => c.lastRecord !== null)).toBe(true)
    expect(register.defects).toHaveLength(2)
    expect(register.defects.filter((d) => d.closedDate === null)).toHaveLength(1)
    const ffaWeekly = register.checklists.find((c) => c.template.presetKey === 'ffa_weekly')!
    expect(checklistDue(ffaWeekly.template, ffaWeekly.lastRecord, TODAY).status).toBe('overdue')
  })

  it('has about 12 ship certificates: one expiring soon, one survey window open now', async () => {
    const register = (await loadCurrentShipRegister(db))!
    expect(register.certificates.length).toBeGreaterThanOrEqual(12)
    const alerts = (await getAllSettings(db)).alerts
    expect(register.certificates.filter((c) => shipCertificateStatus(c, TODAY, alerts).status === 'expiring_soon').map((c) => c.typeKey)).toEqual(['ism_smc'])
    expect(register.certificates.filter((c) => surveyWindows(c, TODAY).some((w) => w.status === 'open')).map((c) => c.typeKey)).toEqual(['safety_equipment'])
    expect(register.certificates.every((c) => c.number.includes('DEMO'))).toBe(true)
  })

  it('stores placeholder pictures for equipment, a defect line and a certificate', async () => {
    const owners = (await listAllAttachments(db)).map((a) => a.ownerTable)
    expect(owners.filter((o) => o === 'lsa_item')).toHaveLength(2)
    expect(owners.filter((o) => o === 'checklist_record_item')).toHaveLength(1)
    expect(owners.filter((o) => o === 'ship_certificate')).toHaveLength(1)
  })
})

describe('fresh variant (?seed=fresh)', () => {
  it('creates the person, ship and contract but no documents, scans or Me records', async () => {
    const fresh = await makeTestDb()
    const store = new MemoryAttachmentStore()
    expect(await seedDemo(fresh, () => NOW, { attachmentStore: store, meData: false })).toEqual({ seeded: true })
    const person = await getFirstPerson(fresh)
    expect(person?.fullName).toBe('Sample Officer')
    expect(await listCertificates(fresh, person!.id, { includeSuperseded: true })).toEqual([])
    expect(await listAllAttachments(fresh)).toEqual([])
    expect(store.files.size).toBe(0)
    expect(await fresh.query('SELECT (SELECT COUNT(*) FROM lsa_item) + (SELECT COUNT(*) FROM ship_certificate) + (SELECT COUNT(*) FROM checklist_template) AS n')).toEqual([{ n: 0 }])
    await fresh.close()
  })
})
