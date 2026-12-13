/**
 * `employer` repository: the manning agency (`kind: 'agency'`) and the principal / company
 * (`kind: 'principal'`). Several rows of a kind are allowed (history); the profile shows the
 * newest of each kind (`getCurrentEmployer`).
 */
import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type EmployerInput, type EmployerPatch, employerInputSchema, employerKindSchema, employerPatchSchema } from '@/domain/schemas'
import { EMPLOYER_KINDS, type Employer, type EmployerKind, type EmployerRow } from '@/domain/types'
import { type Executor, asText, asTextOrNull, buildUpdate, validateWith, withTransaction } from './_shared'

export type { EmployerInput, EmployerPatch } from '@/domain/schemas'

const SELECT = 'SELECT id, person_id, kind, name, address, contact_person, phone, email, notes, created_at, updated_at FROM employer'

function asKind(value: unknown): EmployerKind {
  return (EMPLOYER_KINDS as readonly unknown[]).includes(value) ? (value as EmployerKind) : 'agency'
}

export function rowToEmployer(row: EmployerRow): Employer {
  return {
    id: row.id,
    personId: row.person_id,
    kind: asKind(row.kind),
    name: asText(row.name),
    address: asTextOrNull(row.address),
    contactPerson: asTextOrNull(row.contact_person),
    phone: asTextOrNull(row.phone),
    email: asTextOrNull(row.email),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function employerToRow(e: Employer): EmployerRow {
  return {
    id: e.id,
    person_id: e.personId,
    kind: e.kind,
    name: e.name,
    address: e.address,
    contact_person: e.contactPerson,
    phone: e.phone,
    email: e.email,
    notes: e.notes,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  }
}

/** All of a person's employers: agencies first, then principals; newest first within a kind. */
export async function listEmployers(db: Executor, personId: string): Promise<Employer[]> {
  const rows = await db.query<EmployerRow>(
    `${SELECT} WHERE person_id = ? ORDER BY CASE kind WHEN 'agency' THEN 0 ELSE 1 END, created_at DESC, rowid DESC`,
    [personId],
  )
  return rows.map(rowToEmployer)
}

export async function getEmployer(db: Executor, id: string): Promise<Employer | null> {
  const rows = await db.query<EmployerRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToEmployer(row) : null
}

export async function requireEmployer(db: Executor, id: string): Promise<Employer> {
  const employer = await getEmployer(db, id)
  if (!employer) throw new NotFoundError('employer', id)
  return employer
}

/** The newest employer of a kind, or null. */
export async function getCurrentEmployer(db: Executor, personId: string, kind: EmployerKind): Promise<Employer | null> {
  validateWith(employerKindSchema, kind, 'employer kind')
  const rows = await db.query<EmployerRow>(`${SELECT} WHERE person_id = ? AND kind = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`, [personId, kind])
  const row = rows[0]
  return row ? rowToEmployer(row) : null
}

export async function createEmployer(db: Executor, input: EmployerInput): Promise<Employer> {
  const data = validateWith(employerInputSchema, input, 'employer')
  const now = nowIso()
  const employer: Employer = {
    id: newId(),
    personId: data.personId,
    kind: data.kind,
    name: data.name ?? '',
    address: data.address ?? null,
    contactPerson: data.contactPerson ?? null,
    phone: data.phone ?? null,
    email: data.email ?? null,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
  await db.run(
    'INSERT INTO employer (id, person_id, kind, name, address, contact_person, phone, email, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [employer.id, employer.personId, employer.kind, employer.name, employer.address, employer.contactPerson, employer.phone, employer.email, employer.notes, now, now],
  )
  return employer
}

export async function updateEmployer(db: Executor, id: string, patch: EmployerPatch): Promise<Employer> {
  const data = validateWith(employerPatchSchema, patch, 'employer')
  return withTransaction(db, async (tx) => {
    const update = buildUpdate({
      table: 'employer',
      set: {
        kind: data.kind,
        name: data.name,
        address: data.address,
        contact_person: data.contactPerson,
        phone: data.phone,
        email: data.email,
        notes: data.notes,
        updated_at: nowIso(),
      },
      whereValue: id,
    })
    if (!update) return requireEmployer(tx, id)
    const result = await tx.run(update.sql, update.params)
    if (result.changes === 0) throw new NotFoundError('employer', id)
    return requireEmployer(tx, id)
  })
}

export async function deleteEmployer(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM employer WHERE id = ?', [id])
  return result.changes > 0
}

export const employersRepo = {
  list: listEmployers,
  get: getEmployer,
  require: requireEmployer,
  getCurrent: getCurrentEmployer,
  create: createEmployer,
  update: updateEmployer,
  delete: deleteEmployer,
}
