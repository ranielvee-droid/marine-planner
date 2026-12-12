import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { makeTestDb, seedAssignment, seedPerson } from '@/test/utils'
import { createPerson, deletePerson, getFirstPerson, getPerson, listPersons, personsRepo, updatePerson } from './persons'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('personsRepo', () => {
  it('creates with defaults and reads back camelCase objects', async () => {
    const person = await createPerson(db)
    expect(person).toMatchObject({ fullName: '', rank: '' })
    expect(person.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(person.createdAt).toBe(person.updatedAt)
    expect(await getPerson(db, person.id)).toEqual(person)
    expect(await getPerson(db, 'missing')).toBeNull()
  })

  it('keeps unicode and empty strings intact', async () => {
    const person = await createPerson(db, { fullName: 'Ñoño Müller 船長 👨‍✈️', rank: '' })
    expect((await getPerson(db, person.id))?.fullName).toBe('Ñoño Müller 船長 👨‍✈️')
    expect((await getPerson(db, person.id))?.rank).toBe('')
  })

  it('lists oldest first and exposes the first person for boot routing', async () => {
    expect(await getFirstPerson(db)).toBeNull()
    const a = await createPerson(db, { fullName: 'A' })
    const b = await createPerson(db, { fullName: 'B' })
    expect((await listPersons(db)).map((p) => p.id)).toEqual([a.id, b.id])
    expect((await getFirstPerson(db))?.id).toBe(a.id)
  })

  it('updates only the provided fields and bumps updated_at', async () => {
    const person = await createPerson(db, { fullName: 'Before', rank: 'Cadet' })
    await new Promise((r) => setTimeout(r, 2))
    const updated = await updatePerson(db, person.id, { rank: 'Third Officer' })
    expect(updated).toMatchObject({ fullName: 'Before', rank: 'Third Officer' })
    expect(updated.updatedAt > person.updatedAt).toBe(true)
    expect(await updatePerson(db, person.id, {})).toEqual(updated)
  })

  it('rejects invalid input and unknown ids', async () => {
    await expect(createPerson(db, { fullName: 'x'.repeat(201) })).rejects.toBeInstanceOf(ValidationError)
    await expect(createPerson(db, { fullName: 42 as unknown as string })).rejects.toBeInstanceOf(ValidationError)
    await expect(updatePerson(db, 'missing', { rank: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(personsRepo.require(db, 'missing')).rejects.toMatchObject({ code: 'not_found' })
  })

  it('deletes the person and cascades to their assignments', async () => {
    const person = await seedPerson(db)
    const assignment = await seedAssignment(db, { personId: person.id })
    expect(await deletePerson(db, person.id)).toBe(true)
    expect(await deletePerson(db, person.id)).toBe(false)
    expect(await db.query('SELECT id FROM ship_assignment WHERE id = ?', [assignment.id])).toEqual([])
  })
})
