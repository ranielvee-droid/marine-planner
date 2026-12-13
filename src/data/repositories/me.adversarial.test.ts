// Adversarial cases for the Phase 2 (Me) repositories: races, hostile strings, tampered rows,
// prototype pollution, and a backup/restore round trip of every new table.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBackup, restoreBackup } from '@/data/backup'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { ValidationError } from '@/domain/errors'
import { makeTestDb, seedAssignment, seedPerson } from '@/test/utils'
import { createBankAccount, listBankAccounts } from './bankAccounts'
import { createCertificate, getCertificate, getRenewalHistory, listCertificates, renewCertificate, updateCertificate } from './certificates'
import { createEmployer } from './employers'
import { createHomeLeavePlan } from './homeLeavePlans'
import { createNextOfKin, listNextOfKin, updateNextOfKin } from './nextOfKin'
import { getPersonProfile, upsertPersonProfile } from './personProfiles'
import { createSeaServiceEntry } from './seaServiceEntries'

let db: SqlJsDatabase
let personId: string

beforeEach(async () => {
  db = await makeTestDb()
  personId = (await seedPerson(db)).id
})
afterEach(async () => {
  vi.restoreAllMocks()
  await db.close()
})

describe('races', () => {
  it('racing "make primary" calls leave exactly one primary next of kin', async () => {
    const kin = await Promise.all(Array.from({ length: 6 }, (_, i) => createNextOfKin(db, { personId, name: `K${i}` })))
    await Promise.all(kin.map((k) => updateNextOfKin(db, k.id, { isPrimary: true })))
    expect((await listNextOfKin(db, personId)).filter((k) => k.isPrimary)).toHaveLength(1)
  })

  it('racing first bank accounts: exactly one becomes primary', async () => {
    await Promise.all(Array.from({ length: 5 }, (_, i) => createBankAccount(db, { personId, bankName: `B${i}` })))
    expect((await listBankAccounts(db, personId)).filter((a) => a.isPrimary)).toHaveLength(1)
  })

  it('racing profile upserts create one row and keep every field', async () => {
    await Promise.all([
      upsertPersonProfile(db, personId, { nationality: 'Filipino' }),
      upsertPersonProfile(db, personId, { shoeSize: '42' }),
      upsertPersonProfile(db, personId, { crewId: 'CREW-000000' }),
    ])
    expect(await db.query('SELECT COUNT(*) AS n FROM person_profile')).toEqual([{ n: 1 }])
    expect(await getPersonProfile(db, personId)).toMatchObject({ nationality: 'Filipino', shoeSize: '42', crewId: 'CREW-000000' })
  })

  it('two renewals of the same record at once: one wins, the other is a conflict', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'coc' })
    const results = await Promise.allSettled([renewCertificate(db, c.id, { number: 'A' }), renewCertificate(db, c.id, { number: 'B' })])
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await listCertificates(db, personId)).toHaveLength(1)
    expect(await getRenewalHistory(db, (await listCertificates(db, personId))[0]?.id ?? '')).toHaveLength(1)
  })
})

describe('hostile input', () => {
  it('stores SQL-looking, unicode and RTL text verbatim', async () => {
    const nasty = "'); DROP TABLE certificate; -- Ñoño 船長 ‮evil 👨‍✈️"
    const c = await createCertificate(db, { personId, customType: nasty, number: nasty, notes: nasty })
    expect(await getCertificate(db, c.id)).toMatchObject({ customType: nasty, number: nasty, notes: nasty })
    expect(await db.query("SELECT name FROM sqlite_master WHERE name = 'certificate'")).toHaveLength(1)
  })

  it('ignores extra keys, including __proto__, in inputs', async () => {
    const input = JSON.parse('{"__proto__": {"polluted": true}, "nationality": "Filipino", "bogus": 1}') as Record<string, unknown>
    const profile = await upsertPersonProfile(db, personId, input)
    expect(profile.nationality).toBe('Filipino')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(profile).not.toHaveProperty('bogus')
  })

  it('rejects wrong types, oversize text and non-calendar dates at the boundary', async () => {
    await expect(createCertificate(db, { personId, number: 42 as unknown as string })).rejects.toBeInstanceOf(ValidationError)
    await expect(createCertificate(db, { personId, notes: 'x'.repeat(4001) })).rejects.toBeInstanceOf(ValidationError)
    await expect(createCertificate(db, { personId, issueDate: '2026-1-1' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createCertificate(db, { personId, typeKey: 'Passport' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createCertificate(db, { personId, typeKey: '__proto__' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createSeaServiceEntry(db, { personId, grt: '32000' as unknown as number })).rejects.toBeInstanceOf(ValidationError)
    await expect(createEmployer(db, { personId, kind: 'agency', name: null as unknown as string })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateCertificate(db, 'x', { workflow: 'IN_RENEWAL' as never })).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('tampered stored rows read safely', () => {
  it('unknown enum values fall back; no_expiry hides a stored expiry date', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'coc', expiryDate: '2030-01-01' })
    await db.run("UPDATE certificate SET category = 'weird', workflow = 'x', original_location = 'moon', no_expiry = 1 WHERE id = ?", [c.id])
    expect(await getCertificate(db, c.id)).toMatchObject({ category: 'other', workflow: 'none', originalLocation: 'with_me', noExpiry: true, expiryDate: null })
  })

  it('non-numeric REAL columns read as null', async () => {
    await upsertPersonProfile(db, personId, { heightCm: 170 })
    await db.run("UPDATE person_profile SET height_cm = 'tall', weight_kg = '70.5'")
    expect(await getPersonProfile(db, personId)).toMatchObject({ heightCm: null, weightKg: 70.5 })
  })
})

describe('backup round trip of the Me tables', () => {
  it('every new table, the renewal chain and GRT/kW survive backup → wipe → restore', async () => {
    const contract = await seedAssignment(db, { personId })
    await db.run('UPDATE ship SET grt = 32000, kw = 9000')
    await upsertPersonProfile(db, personId, { nationality: 'Filipino', heightCm: 172.5, crewId: 'CREW-000000' })
    await createNextOfKin(db, { personId, name: 'Sample Relative' })
    await createEmployer(db, { personId, kind: 'agency', name: 'Example Manning Agency Inc.' })
    await createBankAccount(db, { personId, bankName: 'Example Bank', accountNumber: '000123456789' })
    const v1 = await createCertificate(db, { personId, typeKey: 'coc', number: 'C1' })
    const { current: v2 } = await renewCertificate(db, v1.id, { number: 'C2' })
    await createSeaServiceEntry(db, { personId, vesselName: 'MV Sample Trader', grt: 32500, rank: 'Deck Cadet' })
    await createHomeLeavePlan(db, { personId, assignmentId: contract.id, plannedLeaveDays: 60 })

    const tables = ['person_profile', 'next_of_kin', 'employer', 'bank_account', 'certificate', 'sea_service_entry', 'home_leave_plan', 'ship']
    const before: Record<string, unknown[]> = {}
    for (const t of tables) before[t] = await db.query(`SELECT * FROM ${t} ORDER BY rowid`)

    const backup = await createBackup(db, { kind: 'manual', appVersion: '0.2.0', device: { id: 'd', name: 'n' } })
    expect(backup.manifest.counts).toMatchObject({ person_profile: 1, next_of_kin: 1, employer: 1, bank_account: 1, certificate: 2, sea_service_entry: 1, home_leave_plan: 1 })
    // Wipe and restore.
    await db.run('DELETE FROM person')
    await restoreBackup(db, backup.bytes)
    for (const t of tables) expect(await db.query(`SELECT * FROM ${t} ORDER BY rowid`), t).toEqual(before[t])
    expect((await getRenewalHistory(db, v2.id)).map((c) => c.id)).toEqual([v1.id])
  })
})
