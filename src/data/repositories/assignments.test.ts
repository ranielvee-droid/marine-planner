import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { DatabaseError, NotFoundError, ValidationError } from '@/domain/errors'
import { makeTestDb, seedAssignment, seedPerson, seedShip } from '@/test/utils'
import {
  clearCurrentAssignment,
  createAssignment,
  deleteAssignment,
  derivePlannedSignOff,
  getCurrentAssignment,
  listAssignmentsForPerson,
  listAssignmentsForShip,
  setCurrentAssignment,
  updateAssignment,
} from './assignments'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('derivePlannedSignOff', () => {
  it('adds the contract months to the sign-on date', () => {
    expect(derivePlannedSignOff('2026-10-01', 6)).toBe('2027-04-01')
    expect(derivePlannedSignOff('2026-08-31', 6)).toBe('2027-02-28')
    expect(derivePlannedSignOff('2026-10-01', 0)).toBe('2026-10-01')
    expect(derivePlannedSignOff(null, 6)).toBeNull()
    expect(derivePlannedSignOff('2026-10-01', null)).toBeNull()
    expect(derivePlannedSignOff('2026-10-01', undefined)).toBeNull()
  })
})

describe('assignmentsRepo', () => {
  it('derives plannedSignOffDate on create unless set explicitly', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    const derived = await createAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2026-10-01', contractMonths: 6 })
    expect(derived.plannedSignOffDate).toBe('2027-04-01')
    const manual = await createAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2026-10-01', contractMonths: 6, plannedSignOffDate: '2027-03-15' })
    expect(manual.plannedSignOffDate).toBe('2027-03-15')
    const cleared = await createAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2026-10-01', contractMonths: 6, plannedSignOffDate: null })
    expect(cleared.plannedSignOffDate).toBeNull()
    const undated = await createAssignment(db, { personId: person.id, shipId: ship.id })
    expect(undated).toMatchObject({ plannedSignOffDate: null, signOnDate: null, contractMonths: null, rank: '', isCurrent: false, notes: null })
  })

  it('re-derives on update when dates change and the planned date was not set by hand', async () => {
    const a = await seedAssignment(db, { signOnDate: '2026-10-01', contractMonths: 6 })
    expect(a.plannedSignOffDate).toBe('2027-04-01')
    const longer = await updateAssignment(db, a.id, { contractMonths: 8 })
    expect(longer.plannedSignOffDate).toBe('2027-06-01')
    const moved = await updateAssignment(db, a.id, { signOnDate: '2026-11-15' })
    expect(moved.plannedSignOffDate).toBe('2027-07-15')
    // Unrelated patches leave it alone.
    expect((await updateAssignment(db, a.id, { notes: 'hello' })).plannedSignOffDate).toBe('2027-07-15')
  })

  it('keeps a manually set planned date when dates change, until it is cleared', async () => {
    const a = await seedAssignment(db, { signOnDate: '2026-10-01', contractMonths: 6 })
    const manual = await updateAssignment(db, a.id, { plannedSignOffDate: '2027-03-20' })
    expect(manual.plannedSignOffDate).toBe('2027-03-20')
    expect((await updateAssignment(db, a.id, { contractMonths: 9 })).plannedSignOffDate).toBe('2027-03-20')
    // Clearing by hand is also manual...
    expect((await updateAssignment(db, a.id, { plannedSignOffDate: null })).plannedSignOffDate).toBeNull()
    // ...but a null planned date is derived again on the next date change.
    expect((await updateAssignment(db, a.id, { contractMonths: 4 })).plannedSignOffDate).toBe('2027-02-01')
  })

  it('setCurrent clears the person’s other current contracts only', async () => {
    const person = await seedPerson(db)
    const other = await seedPerson(db, { fullName: 'Other' })
    const first = await seedAssignment(db, { personId: person.id })
    const second = await seedAssignment(db, { personId: person.id, isCurrent: false })
    const othersCurrent = await seedAssignment(db, { personId: other.id })
    expect((await getCurrentAssignment(db, person.id))?.id).toBe(first.id)

    const now = await setCurrentAssignment(db, second.id)
    expect(now.isCurrent).toBe(true)
    expect((await getCurrentAssignment(db, person.id))?.id).toBe(second.id)
    const rows = await listAssignmentsForPerson(db, person.id)
    expect(rows.filter((r) => r.isCurrent).map((r) => r.id)).toEqual([second.id])
    expect((await getCurrentAssignment(db, other.id))?.id).toBe(othersCurrent.id)

    expect(await clearCurrentAssignment(db, person.id)).toBe(1)
    expect(await getCurrentAssignment(db, person.id)).toBeNull()
    await expect(setCurrentAssignment(db, 'missing')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('creating with isCurrent: true replaces the previous current contract atomically', async () => {
    const person = await seedPerson(db)
    const first = await seedAssignment(db, { personId: person.id })
    const second = await seedAssignment(db, { personId: person.id })
    expect((await getCurrentAssignment(db, person.id))?.id).toBe(second.id)
    expect((await listAssignmentsForPerson(db, person.id)).find((a) => a.id === first.id)?.isCurrent).toBe(false)
    // Setting isCurrent through update behaves the same.
    await updateAssignment(db, first.id, { isCurrent: true })
    expect((await listAssignmentsForPerson(db, person.id)).filter((a) => a.isCurrent).map((a) => a.id)).toEqual([first.id])
  })

  it('lists per person and per ship, current first then newest sign-on', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    const old = await seedAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2024-01-01', isCurrent: false })
    const undated = await seedAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: null, contractMonths: null, isCurrent: false })
    const recent = await seedAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2025-06-01', isCurrent: false })
    const current = await seedAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2023-01-01', isCurrent: true })
    expect((await listAssignmentsForPerson(db, person.id)).map((a) => a.id)).toEqual([current.id, recent.id, old.id, undated.id])
    expect((await listAssignmentsForShip(db, ship.id)).map((a) => a.id)).toEqual([current.id, recent.id, old.id, undated.id])
    expect(await listAssignmentsForPerson(db, 'nobody')).toEqual([])
  })

  it('validates dates and foreign keys', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    await expect(createAssignment(db, { personId: person.id, shipId: ship.id, signOnDate: '2026-02-30' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createAssignment(db, { personId: person.id, shipId: ship.id, contractMonths: -1 })).rejects.toBeInstanceOf(ValidationError)
    await expect(createAssignment(db, { personId: 'ghost', shipId: ship.id })).rejects.toBeInstanceOf(DatabaseError)
    await expect(createAssignment(db, { personId: person.id, shipId: 'ghost' })).rejects.toThrow(/FOREIGN KEY/)
    await expect(updateAssignment(db, 'missing', { notes: 'x' })).rejects.toBeInstanceOf(NotFoundError)
  })

  it('stores booleans as 0/1 and reads them back as booleans', async () => {
    const a = await seedAssignment(db)
    expect(await db.query('SELECT is_current FROM ship_assignment WHERE id = ?', [a.id])).toEqual([{ is_current: 1 }])
    expect((await listAssignmentsForPerson(db, a.personId))[0]?.isCurrent).toBe(true)
  })

  it('can run inside a caller’s transaction', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    await expect(
      db.transaction(async (tx) => {
        await createAssignment(tx, { personId: person.id, shipId: ship.id, isCurrent: true })
        await createAssignment(tx, { personId: person.id, shipId: ship.id, isCurrent: true })
        throw new Error('undo everything')
      }),
    ).rejects.toThrow('undo everything')
    expect(await listAssignmentsForPerson(db, person.id)).toEqual([])
    await db.transaction(async (tx) => {
      const a = await createAssignment(tx, { personId: person.id, shipId: ship.id })
      await setCurrentAssignment(tx, a.id)
    })
    expect(await getCurrentAssignment(db, person.id)).not.toBeNull()
  })

  it('deletes and cascades to the watch schedule', async () => {
    const a = await seedAssignment(db)
    await db.run("INSERT INTO watch_schedule (id, assignment_id, pattern, blocks_json, created_at, updated_at) VALUES ('w', ?, '4-8', '[]', 't', 't')", [a.id])
    expect(await deleteAssignment(db, a.id)).toBe(true)
    expect(await deleteAssignment(db, a.id)).toBe(false)
    expect(await db.query('SELECT id FROM watch_schedule')).toEqual([])
  })
})
