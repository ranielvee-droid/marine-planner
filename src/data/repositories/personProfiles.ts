/**
 * `person_profile` repository: personal details, one row per person (1:1). The row is created on
 * the first `upsertPersonProfile`; until then `getPersonProfile` returns null and the UI shows
 * empty fields.
 */
import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type PersonProfilePatch, idSchema, personProfilePatchSchema } from '@/domain/schemas'
import type { PersonProfile, PersonProfileRow } from '@/domain/types'
import { type Executor, asNumberOrNull, asTextOrNull, buildUpdate, validateWith, withTransaction } from './_shared'

export type { PersonProfilePatch } from '@/domain/schemas'

const COLUMNS =
  'id, person_id, date_of_birth, place_of_birth, nationality, sex, height_cm, weight_kg, blood_type, photo_attachment_id, address, mobile, email, crew_id, coverall_size, boilersuit_size, shoe_size, created_at, updated_at'
const SELECT = `SELECT ${COLUMNS} FROM person_profile`

export function rowToPersonProfile(row: PersonProfileRow): PersonProfile {
  return {
    id: row.id,
    personId: row.person_id,
    dateOfBirth: asTextOrNull(row.date_of_birth),
    placeOfBirth: asTextOrNull(row.place_of_birth),
    nationality: asTextOrNull(row.nationality),
    sex: asTextOrNull(row.sex),
    heightCm: asNumberOrNull(row.height_cm),
    weightKg: asNumberOrNull(row.weight_kg),
    bloodType: asTextOrNull(row.blood_type),
    photoAttachmentId: asTextOrNull(row.photo_attachment_id),
    address: asTextOrNull(row.address),
    mobile: asTextOrNull(row.mobile),
    email: asTextOrNull(row.email),
    crewId: asTextOrNull(row.crew_id),
    coverallSize: asTextOrNull(row.coverall_size),
    boilersuitSize: asTextOrNull(row.boilersuit_size),
    shoeSize: asTextOrNull(row.shoe_size),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function personProfileToRow(p: PersonProfile): PersonProfileRow {
  return {
    id: p.id,
    person_id: p.personId,
    date_of_birth: p.dateOfBirth,
    place_of_birth: p.placeOfBirth,
    nationality: p.nationality,
    sex: p.sex,
    height_cm: p.heightCm,
    weight_kg: p.weightKg,
    blood_type: p.bloodType,
    photo_attachment_id: p.photoAttachmentId,
    address: p.address,
    mobile: p.mobile,
    email: p.email,
    crew_id: p.crewId,
    coverall_size: p.coverallSize,
    boilersuit_size: p.boilersuitSize,
    shoe_size: p.shoeSize,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  }
}

export async function getPersonProfile(db: Executor, personId: string): Promise<PersonProfile | null> {
  const rows = await db.query<PersonProfileRow>(`${SELECT} WHERE person_id = ?`, [personId])
  const row = rows[0]
  return row ? rowToPersonProfile(row) : null
}

function patchColumns(data: PersonProfilePatch): Record<string, string | number | null | undefined> {
  return {
    date_of_birth: data.dateOfBirth,
    place_of_birth: data.placeOfBirth,
    nationality: data.nationality,
    sex: data.sex,
    height_cm: data.heightCm,
    weight_kg: data.weightKg,
    blood_type: data.bloodType,
    photo_attachment_id: data.photoAttachmentId,
    address: data.address,
    mobile: data.mobile,
    email: data.email,
    crew_id: data.crewId,
    coverall_size: data.coverallSize,
    boilersuit_size: data.boilersuitSize,
    shoe_size: data.shoeSize,
  }
}

/**
 * Creates the profile on first use, otherwise applies a partial patch (`undefined` = unchanged,
 * `null` = cleared). Throws `NotFoundError` when the person does not exist, `ValidationError`
 * on bad input.
 */
export async function upsertPersonProfile(db: Executor, personId: string, patch: PersonProfilePatch): Promise<PersonProfile> {
  validateWith(idSchema, personId, 'person id')
  const data = validateWith(personProfilePatchSchema, patch, 'profile')
  return withTransaction(db, async (tx) => {
    const person = await tx.query<{ id: string }>('SELECT id FROM person WHERE id = ?', [personId])
    if (person.length === 0) throw new NotFoundError('person', personId)
    const now = nowIso()
    const existing = await getPersonProfile(tx, personId)
    if (!existing) {
      const columns = patchColumns(data)
      const names = ['id', 'person_id', 'created_at', 'updated_at']
      const values: (string | number | null)[] = [newId(), personId, now, now]
      for (const [column, value] of Object.entries(columns)) {
        if (value === undefined) continue
        names.push(column)
        values.push(value)
      }
      await tx.run(`INSERT INTO person_profile (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, values)
    } else {
      const update = buildUpdate({ table: 'person_profile', set: { ...patchColumns(data), updated_at: now }, whereColumn: 'person_id', whereValue: personId })
      if (update) await tx.run(update.sql, update.params)
    }
    const saved = await getPersonProfile(tx, personId)
    if (!saved) throw new NotFoundError('person_profile', personId)
    return saved
  })
}

export async function deletePersonProfile(db: Executor, personId: string): Promise<boolean> {
  const result = await db.run('DELETE FROM person_profile WHERE person_id = ?', [personId])
  return result.changes > 0
}

export const personProfilesRepo = {
  get: getPersonProfile,
  upsert: upsertPersonProfile,
  delete: deletePersonProfile,
}
