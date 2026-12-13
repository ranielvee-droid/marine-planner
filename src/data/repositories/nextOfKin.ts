/** `next_of_kin` repository (1..n per person; at most one primary contact). */
import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type NextOfKinInput, type NextOfKinPatch, nextOfKinInputSchema, nextOfKinPatchSchema } from '@/domain/schemas'
import type { NextOfKin, NextOfKinRow } from '@/domain/types'
import { type Executor, asText, asTextOrNull, boolToInt, buildUpdate, intToBool, validateWith, withTransaction } from './_shared'

export type { NextOfKinInput, NextOfKinPatch } from '@/domain/schemas'

const SELECT = 'SELECT id, person_id, name, relationship, address, phone, phone_alt, email, is_primary, notes, created_at, updated_at FROM next_of_kin'
/** Primary contact first, then in the order they were added. */
const ORDER = 'ORDER BY is_primary DESC, created_at ASC, rowid ASC'

export function rowToNextOfKin(row: NextOfKinRow): NextOfKin {
  return {
    id: row.id,
    personId: row.person_id,
    name: asText(row.name),
    relationship: asTextOrNull(row.relationship),
    address: asTextOrNull(row.address),
    phone: asTextOrNull(row.phone),
    phoneAlt: asTextOrNull(row.phone_alt),
    email: asTextOrNull(row.email),
    isPrimary: intToBool(row.is_primary),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function nextOfKinToRow(k: NextOfKin): NextOfKinRow {
  return {
    id: k.id,
    person_id: k.personId,
    name: k.name,
    relationship: k.relationship,
    address: k.address,
    phone: k.phone,
    phone_alt: k.phoneAlt,
    email: k.email,
    is_primary: boolToInt(k.isPrimary),
    notes: k.notes,
    created_at: k.createdAt,
    updated_at: k.updatedAt,
  }
}

export async function listNextOfKin(db: Executor, personId: string): Promise<NextOfKin[]> {
  const rows = await db.query<NextOfKinRow>(`${SELECT} WHERE person_id = ? ${ORDER}`, [personId])
  return rows.map(rowToNextOfKin)
}

export async function getNextOfKin(db: Executor, id: string): Promise<NextOfKin | null> {
  const rows = await db.query<NextOfKinRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToNextOfKin(row) : null
}

export async function requireNextOfKin(db: Executor, id: string): Promise<NextOfKin> {
  const kin = await getNextOfKin(db, id)
  if (!kin) throw new NotFoundError('next_of_kin', id)
  return kin
}

async function clearPrimary(tx: Executor, personId: string, exceptId: string, now: string): Promise<void> {
  await tx.run('UPDATE next_of_kin SET is_primary = 0, updated_at = ? WHERE person_id = ? AND is_primary = 1 AND id <> ?', [now, personId, exceptId])
}

/** Adds a contact. The person's first contact becomes primary unless `isPrimary: false` is given. */
export async function createNextOfKin(db: Executor, input: NextOfKinInput): Promise<NextOfKin> {
  const data = validateWith(nextOfKinInputSchema, input, 'next of kin')
  return withTransaction(db, async (tx) => {
    const now = nowIso()
    const existing = await tx.query<{ n: number }>('SELECT COUNT(*) AS n FROM next_of_kin WHERE person_id = ?', [data.personId])
    const kin: NextOfKin = {
      id: newId(),
      personId: data.personId,
      name: data.name ?? '',
      relationship: data.relationship ?? null,
      address: data.address ?? null,
      phone: data.phone ?? null,
      phoneAlt: data.phoneAlt ?? null,
      email: data.email ?? null,
      isPrimary: data.isPrimary ?? Number(existing[0]?.n ?? 0) === 0,
      notes: data.notes ?? null,
      createdAt: now,
      updatedAt: now,
    }
    await tx.run(
      'INSERT INTO next_of_kin (id, person_id, name, relationship, address, phone, phone_alt, email, is_primary, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [kin.id, kin.personId, kin.name, kin.relationship, kin.address, kin.phone, kin.phoneAlt, kin.email, boolToInt(kin.isPrimary), kin.notes, kin.createdAt, kin.updatedAt],
    )
    if (kin.isPrimary) await clearPrimary(tx, kin.personId, kin.id, now)
    return kin
  })
}

/** Partial patch. `isPrimary: true` clears the person's other primary contact. Throws `NotFoundError`. */
export async function updateNextOfKin(db: Executor, id: string, patch: NextOfKinPatch): Promise<NextOfKin> {
  const data = validateWith(nextOfKinPatchSchema, patch, 'next of kin')
  return withTransaction(db, async (tx) => {
    const current = await requireNextOfKin(tx, id)
    const now = nowIso()
    if (data.isPrimary === true) await clearPrimary(tx, current.personId, id, now)
    const update = buildUpdate({
      table: 'next_of_kin',
      set: {
        name: data.name,
        relationship: data.relationship,
        address: data.address,
        phone: data.phone,
        phone_alt: data.phoneAlt,
        email: data.email,
        is_primary: data.isPrimary === undefined ? undefined : boolToInt(data.isPrimary),
        notes: data.notes,
        updated_at: now,
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireNextOfKin(tx, id)
  })
}

export async function deleteNextOfKin(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM next_of_kin WHERE id = ?', [id])
  return result.changes > 0
}

export const nextOfKinRepo = {
  list: listNextOfKin,
  get: getNextOfKin,
  require: requireNextOfKin,
  create: createNextOfKin,
  update: updateNextOfKin,
  delete: deleteNextOfKin,
}
