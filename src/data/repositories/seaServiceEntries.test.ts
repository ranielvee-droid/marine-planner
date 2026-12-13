import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { seaServiceEntryFormSchema } from '@/domain/schemas'
import { makeTestDb, seedPerson } from '@/test/utils'
import { createSeaServiceEntry, deleteSeaServiceEntry, getSeaServiceEntry, listSeaServiceEntries, updateSeaServiceEntry } from './seaServiceEntries'
import { createShip, getShip, updateShip } from './ships'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('seaServiceEntriesRepo', () => {
  it('creates, lists newest first (undated last), updates and deletes', async () => {
    const person = await seedPerson(db)
    const older = await createSeaServiceEntry(db, { personId: person.id, vesselName: 'MV Sample Trader', grt: 32500.5, kw: 9480, rank: 'Deck Cadet', signOnDate: '2022-01-01', signOffDate: '2022-10-31' })
    const newer = await createSeaServiceEntry(db, { personId: person.id, vesselName: 'MV Example Star', rank: 'Third Officer', signOnDate: '2024-01-01', signOffDate: '2024-09-30' })
    const undated = await createSeaServiceEntry(db, { personId: person.id, vesselName: 'MV Unknown' })
    expect((await listSeaServiceEntries(db, person.id)).map((e) => e.id)).toEqual([newer.id, older.id, undated.id])
    expect(await getSeaServiceEntry(db, older.id)).toMatchObject({ grt: 32500.5, kw: 9480, vesselType: null })
    expect(await updateSeaServiceEntry(db, older.id, { vesselType: 'Bulk carrier', grt: null })).toMatchObject({ vesselType: 'Bulk carrier', grt: null, kw: 9480 })
    await expect(updateSeaServiceEntry(db, 'missing', { rank: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    expect(await deleteSeaServiceEntry(db, undated.id)).toBe(true)
    expect(await deleteSeaServiceEntry(db, undated.id)).toBe(false)
  })

  it('validates numbers and dates; the form needs vessel, rank and ordered dates', async () => {
    const person = await seedPerson(db)
    await expect(createSeaServiceEntry(db, { personId: person.id, grt: -5 })).rejects.toBeInstanceOf(ValidationError)
    await expect(createSeaServiceEntry(db, { personId: person.id, kw: Number.POSITIVE_INFINITY })).rejects.toBeInstanceOf(ValidationError)
    await expect(createSeaServiceEntry(db, { personId: person.id, signOnDate: '2024-13-01' })).rejects.toBeInstanceOf(ValidationError)
    const ok = { vesselName: 'MV X', rank: 'Third Officer', signOnDate: '2024-01-01', signOffDate: '2024-01-01' }
    expect(seaServiceEntryFormSchema.safeParse(ok).success).toBe(true)
    expect(seaServiceEntryFormSchema.safeParse({ ...ok, signOffDate: '2023-12-31' }).success).toBe(false)
    expect(seaServiceEntryFormSchema.safeParse({ ...ok, vesselName: '' }).success).toBe(false)
  })
})

describe('ships gain GRT and kW (schema v2)', () => {
  it('stores, updates and clears them', async () => {
    const ship = await createShip(db, { name: 'MV Example Carrier', grt: 32000, kw: 9000 })
    expect(ship).toMatchObject({ grt: 32000, kw: 9000 })
    expect(await getShip(db, ship.id)).toMatchObject({ grt: 32000, kw: 9000 })
    expect(await updateShip(db, ship.id, { grt: null })).toMatchObject({ grt: null, kw: 9000 })
    expect((await createShip(db, { name: 'MV Bare' })).grt).toBeNull()
    await expect(createShip(db, { name: 'MV Bad', kw: -1 })).rejects.toBeInstanceOf(ValidationError)
  })
})
