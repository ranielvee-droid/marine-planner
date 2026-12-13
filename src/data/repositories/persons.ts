import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type PersonInput, personInputSchema } from '@/domain/schemas'
import type { Person, PersonRow } from '@/domain/types'
import { type Executor, asText, buildUpdate, deleteAttachmentsOfAssignments, deleteAttachmentsOfPersonRecords, validateWith, withTransaction } from './_shared'

export type { PersonInput } from '@/domain/schemas'

const SELECT = 'SELECT id, full_name, rank, created_at, updated_at FROM person'

export function rowToPerson(row: PersonRow): Person {
  return {
    id: row.id,
    fullName: asText(row.full_name),
    rank: asText(row.rank),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function personToRow(person: Person): PersonRow {
  return {
    id: person.id,
    full_name: person.fullName,
    rank: person.rank,
    created_at: person.createdAt,
    updated_at: person.updatedAt,
  }
}

export async function listPersons(db: Executor): Promise<Person[]> {
  const rows = await db.query<PersonRow>(`${SELECT} ORDER BY created_at ASC, rowid ASC`)
  return rows.map(rowToPerson)
}

export async function getPerson(db: Executor, id: string): Promise<Person | null> {
  const rows = await db.query<PersonRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToPerson(row) : null
}

export async function requirePerson(db: Executor, id: string): Promise<Person> {
  const person = await getPerson(db, id)
  if (!person) throw new NotFoundError('person', id)
  return person
}

/** The app's user: the oldest person row (boot routes to onboarding when there is none). */
export async function getFirstPerson(db: Executor): Promise<Person | null> {
  const rows = await db.query<PersonRow>(`${SELECT} ORDER BY created_at ASC, rowid ASC LIMIT 1`)
  const row = rows[0]
  return row ? rowToPerson(row) : null
}

export async function createPerson(db: Executor, input: PersonInput = {}): Promise<Person> {
  const data = validateWith(personInputSchema, input, 'person')
  const now = nowIso()
  const person: Person = { id: newId(), fullName: data.fullName ?? '', rank: data.rank ?? '', createdAt: now, updatedAt: now }
  await db.run('INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [
    person.id,
    person.fullName,
    person.rank,
    person.createdAt,
    person.updatedAt,
  ])
  return person
}

/** Partial patch; fields left `undefined` are unchanged. Throws `NotFoundError`. */
export async function updatePerson(db: Executor, id: string, patch: PersonInput): Promise<Person> {
  const data = validateWith(personInputSchema, patch, 'person')
  const update = buildUpdate({ table: 'person', set: { full_name: data.fullName, rank: data.rank, updated_at: nowIso() }, whereValue: id })
  if (!update) return requirePerson(db, id)
  const result = await db.run(update.sql, update.params)
  if (result.changes === 0) throw new NotFoundError('person', id)
  return requirePerson(db, id)
}

/**
 * Deletes the person and, by cascade, their assignments, watch schedules and Me records (profile,
 * next of kin, employers, bank accounts, certificates, sea service, home leave), with the
 * attachment metadata of all of them. The files stay until `cleanupOrphans` (src/data/attachments)
 * runs; `deletePersonAndFiles` there removes them at once.
 */
export async function deletePerson(db: Executor, id: string): Promise<boolean> {
  return withTransaction(db, async (tx) => {
    await deleteAttachmentsOfAssignments(tx, 'person_id', id)
    await deleteAttachmentsOfPersonRecords(tx, id)
    const result = await tx.run('DELETE FROM person WHERE id = ?', [id])
    await tx.run('DELETE FROM attachment WHERE owner_table = ? AND owner_id = ?', ['person', id])
    return result.changes > 0
  })
}

export const personsRepo = {
  list: listPersons,
  get: getPerson,
  require: requirePerson,
  first: getFirstPerson,
  create: createPerson,
  update: updatePerson,
  delete: deletePerson,
}
