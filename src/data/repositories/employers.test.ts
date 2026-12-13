import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { employerFormSchema } from '@/domain/schemas'
import { makeTestDb, seedPerson } from '@/test/utils'
import { createEmployer, deleteEmployer, getCurrentEmployer, listEmployers, updateEmployer } from './employers'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('employersRepo', () => {
  it('stores the agency and the principal and returns the newest of each kind', async () => {
    const person = await seedPerson(db)
    const agency = await createEmployer(db, { personId: person.id, kind: 'agency', name: 'Example Manning Agency Inc.', contactPerson: 'Sample Crewing Officer' })
    const principal = await createEmployer(db, { personId: person.id, kind: 'principal', name: 'Example Shipping Co. Ltd.' })
    await new Promise((r) => setTimeout(r, 2))
    const newer = await createEmployer(db, { personId: person.id, kind: 'agency', name: 'Example Crewing Ltd.' })
    expect((await listEmployers(db, person.id)).map((e) => e.id)).toEqual([newer.id, agency.id, principal.id])
    expect((await getCurrentEmployer(db, person.id, 'agency'))?.id).toBe(newer.id)
    expect((await getCurrentEmployer(db, person.id, 'principal'))?.id).toBe(principal.id)
    expect(await getCurrentEmployer(db, 'other', 'principal')).toBeNull()
  })

  it('validates the kind and other input', async () => {
    const person = await seedPerson(db)
    await expect(createEmployer(db, { personId: person.id, kind: 'owner' as never, name: 'X' })).rejects.toBeInstanceOf(ValidationError)
    await expect(getCurrentEmployer(db, person.id, 'owner' as never)).rejects.toBeInstanceOf(ValidationError)
    await expect(createEmployer(db, { personId: person.id, kind: 'agency', email: 'x'.repeat(201) })).rejects.toBeInstanceOf(ValidationError)
    expect(employerFormSchema.safeParse({ name: 'X', email: 'crewing@example.com', phone: '+63 2 0000 0000' }).success).toBe(true)
    expect(employerFormSchema.safeParse({ name: '' }).success).toBe(false)
  })

  it('updates, changes kind, deletes; unknown ids throw', async () => {
    const person = await seedPerson(db)
    const e = await createEmployer(db, { personId: person.id, kind: 'agency', name: 'X' })
    expect(await updateEmployer(db, e.id, { kind: 'principal', phone: '+63 2 0000 0000' })).toMatchObject({ kind: 'principal', name: 'X', phone: '+63 2 0000 0000' })
    expect(await updateEmployer(db, e.id, {})).toMatchObject({ kind: 'principal' })
    await expect(updateEmployer(db, 'missing', { name: 'Y' })).rejects.toBeInstanceOf(NotFoundError)
    expect(await deleteEmployer(db, e.id)).toBe(true)
    expect(await deleteEmployer(db, e.id)).toBe(false)
  })
})
