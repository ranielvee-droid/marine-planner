/**
 * Test helpers shared by every module's tests.
 *
 *   const db = await makeTestDb()          // sql.js in memory, foreign keys on, latest schema
 *   const person = await seedPerson(db)
 *   const ship = await seedShip(db, { name: 'MV Example' })
 *   const assignment = await seedAssignment(db, { personId: person.id, shipId: ship.id })
 *
 * All seed data is synthetic. Call `db.close()` in `afterEach` to free memory.
 */
import { openTestDatabase } from '@/data/db/open'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import type { Executor } from '@/data/repositories/_shared'
import { type AssignmentInput, createAssignment } from '@/data/repositories/assignments'
import { type PersonInput, createPerson } from '@/data/repositories/persons'
import { type ShipInput, createShip } from '@/data/repositories/ships'
import type { Person, Ship, ShipAssignment } from '@/domain/types'

/** A fixed "today" for status and planner tests. */
export const TEST_TODAY = '2026-12-12'

/** Fresh in-memory database with the latest schema and foreign keys enabled. */
export async function makeTestDb(): Promise<SqlJsDatabase> {
  return openTestDatabase()
}

export async function seedPerson(db: Executor, overrides: PersonInput = {}): Promise<Person> {
  return createPerson(db, { fullName: 'Test Officer', rank: 'Third Officer', ...overrides })
}

export async function seedShip(db: Executor, overrides: Partial<ShipInput> = {}): Promise<Ship> {
  return createShip(db, {
    name: 'MV Test Vessel',
    imo: '9074729',
    callSign: 'TEST1',
    flag: 'Test Flag',
    shipType: 'Bulk carrier',
    mmsi: '123456789',
    ...overrides,
  })
}

/**
 * Creates a current contract. Missing `personId` / `shipId` are seeded first.
 * Defaults: signed on 2026-10-01 for 6 months (planned sign-off derived: 2027-04-01).
 */
export async function seedAssignment(db: Executor, overrides: Partial<AssignmentInput> = {}): Promise<ShipAssignment> {
  const personId = overrides.personId ?? (await seedPerson(db)).id
  const shipId = overrides.shipId ?? (await seedShip(db)).id
  return createAssignment(db, {
    personId,
    shipId,
    rank: 'Third Officer',
    signOnDate: '2026-10-01',
    contractMonths: 6,
    isCurrent: true,
    ...overrides,
  })
}
