import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { personProfileFormSchema } from '@/domain/schemas'
import { makeTestDb, seedPerson } from '@/test/utils'
import { deletePersonProfile, getPersonProfile, personProfilesRepo, upsertPersonProfile } from './personProfiles'
import { deletePerson } from './persons'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('personProfilesRepo', () => {
  it('has no profile until the first upsert, then creates exactly one row', async () => {
    const person = await seedPerson(db)
    expect(await getPersonProfile(db, person.id)).toBeNull()
    const created = await upsertPersonProfile(db, person.id, { nationality: 'Filipino', heightCm: 172.5, shoeSize: '42' })
    expect(created).toMatchObject({ personId: person.id, nationality: 'Filipino', heightCm: 172.5, shoeSize: '42', dateOfBirth: null, email: null })
    expect(created.createdAt).toBe(created.updatedAt)
    const again = await upsertPersonProfile(db, person.id, { dateOfBirth: '1998-03-14' })
    expect(again).toMatchObject({ id: created.id, nationality: 'Filipino', dateOfBirth: '1998-03-14' })
    expect(await db.query('SELECT COUNT(*) AS n FROM person_profile')).toEqual([{ n: 1 }])
  })

  it('clears fields with null and leaves undefined ones alone', async () => {
    const person = await seedPerson(db)
    await upsertPersonProfile(db, person.id, { email: 'sample.officer@example.com', mobile: '+63 900 000 0000' })
    const cleared = await upsertPersonProfile(db, person.id, { email: null })
    expect(cleared).toMatchObject({ email: null, mobile: '+63 900 000 0000' })
    expect(await upsertPersonProfile(db, person.id, {})).toMatchObject({ mobile: '+63 900 000 0000' })
  })

  it('validates input and the person', async () => {
    const person = await seedPerson(db)
    await expect(upsertPersonProfile(db, person.id, { dateOfBirth: '1998-02-30' })).rejects.toBeInstanceOf(ValidationError)
    await expect(upsertPersonProfile(db, person.id, { heightCm: -1 })).rejects.toBeInstanceOf(ValidationError)
    await expect(upsertPersonProfile(db, person.id, { weightKg: Number.NaN })).rejects.toBeInstanceOf(ValidationError)
    await expect(upsertPersonProfile(db, person.id, { photoAttachmentId: '../etc/passwd' })).rejects.toBeInstanceOf(ValidationError)
    await expect(upsertPersonProfile(db, 'missing', { sex: 'Male' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(upsertPersonProfile(db, '', { sex: 'Male' })).rejects.toBeInstanceOf(ValidationError)
  })

  it('form schema checks e-mail, phone and blood type but allows blanks', () => {
    expect(personProfileFormSchema.safeParse({ email: 'a@b.co', mobile: '+63 (2) 000-0000', bloodType: 'AB-' }).success).toBe(true)
    expect(personProfileFormSchema.safeParse({ email: '', mobile: '', bloodType: '' }).success).toBe(true)
    expect(personProfileFormSchema.safeParse({ email: 'not an email' }).success).toBe(false)
    expect(personProfileFormSchema.safeParse({ mobile: 'call me' }).success).toBe(false)
    expect(personProfileFormSchema.safeParse({ bloodType: 'C+' }).success).toBe(false)
  })

  it('is deleted with the person (cascade) and can be deleted on its own', async () => {
    const a = await seedPerson(db)
    const b = await seedPerson(db)
    await upsertPersonProfile(db, a.id, { sex: 'Male' })
    await upsertPersonProfile(db, b.id, { sex: 'Female' })
    await deletePerson(db, a.id)
    expect(await getPersonProfile(db, a.id)).toBeNull()
    expect(await deletePersonProfile(db, b.id)).toBe(true)
    expect(await personProfilesRepo.delete(db, b.id)).toBe(false)
  })
})
