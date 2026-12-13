import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { nextOfKinFormSchema } from '@/domain/schemas'
import { makeTestDb, seedPerson } from '@/test/utils'
import { createNextOfKin, deleteNextOfKin, getNextOfKin, listNextOfKin, nextOfKinRepo, updateNextOfKin } from './nextOfKin'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('nextOfKinRepo', () => {
  it('the first contact is primary; later ones are not unless asked', async () => {
    const person = await seedPerson(db)
    const mother = await createNextOfKin(db, { personId: person.id, name: 'Sample Relative', relationship: 'Mother', phone: '+63 900 000 0001' })
    const brother = await createNextOfKin(db, { personId: person.id, name: 'Sample Brother', relationship: 'Brother' })
    expect(mother.isPrimary).toBe(true)
    expect(brother.isPrimary).toBe(false)
    expect((await listNextOfKin(db, person.id)).map((k) => k.name)).toEqual(['Sample Relative', 'Sample Brother'])
    expect(await getNextOfKin(db, mother.id)).toEqual(mother)
  })

  it('making another contact primary clears the previous one (one primary per person)', async () => {
    const person = await seedPerson(db)
    const other = await seedPerson(db)
    const a = await createNextOfKin(db, { personId: person.id, name: 'A' })
    const b = await createNextOfKin(db, { personId: person.id, name: 'B' })
    const c = await createNextOfKin(db, { personId: other.id, name: 'C' })
    await updateNextOfKin(db, b.id, { isPrimary: true })
    expect((await listNextOfKin(db, person.id)).map((k) => [k.name, k.isPrimary])).toEqual([
      ['B', true],
      ['A', false],
    ])
    expect((await getNextOfKin(db, c.id))?.isPrimary).toBe(true)
    const d = await createNextOfKin(db, { personId: person.id, name: 'D', isPrimary: true })
    expect((await listNextOfKin(db, person.id)).filter((k) => k.isPrimary).map((k) => k.id)).toEqual([d.id])
    expect((await getNextOfKin(db, a.id))?.isPrimary).toBe(false)
  })

  it('updates fields, validates input and reports missing rows', async () => {
    const person = await seedPerson(db)
    const kin = await createNextOfKin(db, { personId: person.id, name: 'A' })
    expect(await updateNextOfKin(db, kin.id, { address: '1 Example Street', phoneAlt: null })).toMatchObject({ name: 'A', address: '1 Example Street' })
    await expect(updateNextOfKin(db, kin.id, { name: 'x'.repeat(201) })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateNextOfKin(db, 'missing', { name: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(createNextOfKin(db, { personId: '', name: 'x' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createNextOfKin(db, { personId: 'no-such-person', name: 'x' })).rejects.toThrow()
    expect(await deleteNextOfKin(db, kin.id)).toBe(true)
    expect(await nextOfKinRepo.delete(db, kin.id)).toBe(false)
  })

  it('form schema requires a name and checks phone and e-mail', () => {
    expect(nextOfKinFormSchema.safeParse({ name: ' ' }).success).toBe(false)
    expect(nextOfKinFormSchema.safeParse({ name: 'A', phone: '+63 900', email: '' }).success).toBe(true)
    expect(nextOfKinFormSchema.safeParse({ name: 'A', email: 'x@' }).success).toBe(false)
  })
})
