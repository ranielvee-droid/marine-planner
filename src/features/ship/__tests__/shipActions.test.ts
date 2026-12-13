import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getAssignment, getCurrentAssignment, listAssignmentsForPerson, listShips } from '@/data/repositories'
import { makeTestDb, seedAssignment, seedPerson } from '@/test/utils'

import { createShipWithAssignment, signOffAssignment } from '../shipActions'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('sign-off flow (sql.js)', () => {
  it('records the sign-off date and clears the current flag in the row', async () => {
    const contract = await seedAssignment(db)
    await signOffAssignment(db, contract.id, '2027-03-20')
    const rows = await db.query<{ sign_off_date: string; is_current: number }>('SELECT sign_off_date, is_current FROM ship_assignment WHERE id = ?', [
      contract.id,
    ])
    expect(rows[0]).toEqual({ sign_off_date: '2027-03-20', is_current: 0 })
    expect(await getCurrentAssignment(db, contract.personId)).toBeNull()
  })

  it('adds a new ship with a current contract and leaves the signed-off one as history', async () => {
    const old = await seedAssignment(db)
    await signOffAssignment(db, old.id, '2027-03-20')
    const { ship, assignment } = await createShipWithAssignment(db, {
      personId: old.personId,
      name: 'MV Next Vessel',
      imo: null,
      rank: 'Third Officer',
      signOnDate: '2027-05-01',
      contractMonths: 9,
    })
    expect(assignment!.isCurrent).toBe(true)
    expect(assignment!.plannedSignOffDate).toBe('2028-02-01')
    expect((await getCurrentAssignment(db, old.personId))?.shipId).toBe(ship.id)
    expect((await getAssignment(db, old.id))?.signOffDate).toBe('2027-03-20')
    expect(await listShips(db)).toHaveLength(2)
  })

  it('a new current contract replaces a still-current one (one current per person)', async () => {
    const person = await seedPerson(db)
    const first = await seedAssignment(db, { personId: person.id })
    await createShipWithAssignment(db, { personId: person.id, name: 'MV Second', imo: '9074729', rank: '', signOnDate: null, contractMonths: null })
    const all = await listAssignmentsForPerson(db, person.id)
    expect(all.filter((a) => a.isCurrent)).toHaveLength(1)
    expect(all.find((a) => a.id === first.id)?.isCurrent).toBe(false)
  })

  it('creates the person when none exists yet', async () => {
    const { assignment } = await createShipWithAssignment(db, { personId: null, name: 'MV Solo', imo: null, rank: 'Cadet', signOnDate: null, contractMonths: null })
    const people = await db.query<{ id: string; rank: string }>('SELECT id, rank FROM person')
    expect(people).toEqual([{ id: assignment!.personId, rank: 'Cadet' }])
  })

  it('adds a ship only (no contract) without ending the open contract', async () => {
    const person = await seedPerson(db)
    const open = await seedAssignment(db, { personId: person.id })
    const { ship, assignment } = await createShipWithAssignment(db, {
      personId: person.id,
      name: 'MV Earlier Example',
      imo: null,
      rank: '',
      signOnDate: null,
      contractMonths: null,
      startContract: false,
    })
    expect(assignment).toBeNull()
    expect(ship.name).toBe('MV Earlier Example')
    const after = await getAssignment(db, open.id)
    expect(after?.isCurrent).toBe(true)
    expect(after?.signOffDate).toBeNull()
    expect(await listAssignmentsForPerson(db, person.id)).toHaveLength(1)
  })
})
