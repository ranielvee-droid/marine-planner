import { afterEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getCurrentAssignment } from '@/data/repositories/assignments'
import { getPerson } from '@/data/repositories/persons'
import { getShip } from '@/data/repositories/ships'
import { TEST_TODAY, makeTestDb, seedAssignment, seedPerson, seedShip } from './utils'

let db: SqlJsDatabase

afterEach(async () => {
  await db.close()
})

describe('test utils', () => {
  it('makeTestDb gives an isolated, migrated database per call', async () => {
    db = await makeTestDb()
    const other = await makeTestDb()
    await seedPerson(db)
    expect(await other.query('SELECT COUNT(*) AS c FROM person')).toEqual([{ c: 0 }])
    expect(await db.query('SELECT COUNT(*) AS c FROM person')).toEqual([{ c: 1 }])
    await other.close()
  })

  it('seedAssignment seeds its parents and a derived planned sign-off', async () => {
    db = await makeTestDb()
    const assignment = await seedAssignment(db)
    expect(await getPerson(db, assignment.personId)).toMatchObject({ fullName: 'Test Officer' })
    expect(await getShip(db, assignment.shipId)).toMatchObject({ name: 'MV Test Vessel', imo: '9074729' })
    expect(assignment).toMatchObject({ isCurrent: true, signOnDate: '2026-10-01', contractMonths: 6, plannedSignOffDate: '2027-04-01' })
    expect((await getCurrentAssignment(db, assignment.personId))?.id).toBe(assignment.id)
    const ship = await seedShip(db, { name: 'Second', imo: null })
    expect(ship.imo).toBeNull()
    expect(TEST_TODAY).toBe('2026-12-12')
  })
})
