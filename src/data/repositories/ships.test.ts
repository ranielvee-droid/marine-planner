import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { makeTestDb, seedAssignment, seedPerson, seedShip } from '@/test/utils'
import { addAttachment, listAttachmentsFor } from './attachments'
import { createShip, deleteShip, findShipByImo, getShip, listShips, updateShip } from './ships'
import { getWatchScheduleForAssignment, upsertWatchSchedule } from './watchSchedules'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('shipsRepo', () => {
  it('creates ships with optional particulars as null', async () => {
    const ship = await createShip(db, { name: 'MV Example' })
    expect(ship).toMatchObject({ name: 'MV Example', imo: null, callSign: null, flag: null, shipType: null, mmsi: null })
    expect(await getShip(db, ship.id)).toEqual(ship)
  })

  it('accepts an empty name for drafts but not a missing one', async () => {
    const draft = await createShip(db, { name: '' })
    expect(draft.name).toBe('')
    await expect(createShip(db, {} as never)).rejects.toBeInstanceOf(ValidationError)
  })

  it('lists case-insensitively by name', async () => {
    await createShip(db, { name: 'zulu' })
    await createShip(db, { name: 'Alpha' })
    await createShip(db, { name: 'Ñandú' })
    expect((await listShips(db)).map((s) => s.name)).toEqual(['Alpha', 'Ñandú', 'zulu'])
  })

  it('updates with null clearing a field and undefined leaving it alone', async () => {
    const ship = await seedShip(db)
    const updated = await updateShip(db, ship.id, { imo: null, flag: 'Panama' })
    expect(updated).toMatchObject({ imo: null, flag: 'Panama', callSign: ship.callSign, mmsi: ship.mmsi })
    await expect(updateShip(db, 'missing', { name: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(updateShip(db, ship.id, { imo: 'x'.repeat(21) })).rejects.toBeInstanceOf(ValidationError)
  })

  it('finds by IMO', async () => {
    const ship = await seedShip(db, { imo: '9074729' })
    expect((await findShipByImo(db, '9074729'))?.id).toBe(ship.id)
    expect(await findShipByImo(db, '0000000')).toBeNull()
  })

  it('deleting a ship cascades to assignments, watch schedules and its attachments', async () => {
    const person = await seedPerson(db)
    const ship = await seedShip(db)
    const assignment = await seedAssignment(db, { personId: person.id, shipId: ship.id })
    await upsertWatchSchedule(db, { assignmentId: assignment.id, pattern: '4-8' })
    await addAttachment(db, { ownerTable: 'ship', ownerId: ship.id, kind: 'document', fileName: 'particulars.pdf', mime: 'application/pdf' })

    expect(await deleteShip(db, ship.id)).toBe(true)
    expect(await getShip(db, ship.id)).toBeNull()
    expect(await db.query('SELECT id FROM ship_assignment WHERE id = ?', [assignment.id])).toEqual([])
    expect(await getWatchScheduleForAssignment(db, assignment.id)).toBeNull()
    expect(await listAttachmentsFor(db, 'ship', ship.id)).toEqual([])
    // The person survives.
    expect(await db.query('SELECT id FROM person WHERE id = ?', [person.id])).toHaveLength(1)
  })
})
