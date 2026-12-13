/**
 * Helpers shared by the repositories. Repositories are plain async functions whose first
 * parameter is an `Executor`: a `Database`, or the `Transaction` handed out by
 * `db.transaction()`, so any repository call can take part in a caller's transaction.
 */
import type { z } from 'zod'
import { type Database, type SqlParam, type Transaction } from '@/data/db/Database'
import { type TableName, isIdentifier, isTableName } from '@/data/db/tables'
import { ValidationError } from '@/domain/errors'
import { formatZodIssues } from '@/domain/schemas'

export type Executor = Transaction

export function isDatabase(db: Executor): db is Database {
  return typeof (db as Partial<Database>).transaction === 'function'
}

/** Runs `fn` in a new transaction, or inline when `db` already is one. */
export async function withTransaction<T>(db: Executor, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  if (isDatabase(db)) return db.transaction(fn)
  return fn(db)
}

export function validateWith<S extends z.ZodType>(schema: S, value: unknown, what: string): z.output<S> {
  const result = schema.safeParse(value)
  if (!result.success) throw new ValidationError(`Invalid ${what}`, formatZodIssues(result.error))
  return result.data
}

export const boolToInt = (value: boolean): number => (value ? 1 : 0)

export function intToBool(value: unknown): boolean {
  return value === 1 || value === true || value === '1'
}

export function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : value === null || value === undefined ? fallback : String(value)
}

export function asTextOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null
  return typeof value === 'string' ? value : String(value)
}

export function asIntOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value)
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Math.trunc(Number(value))
  return null
}

/** REAL columns (GRT, kW, height, weight): finite numbers only, anything else reads as null. */
export function asNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return null
}

/** Clamp a page size to something SQLite and the UI are happy with. */
export function clampLimit(limit: number | undefined, fallback: number, max = 1000): number {
  if (limit === undefined || !Number.isFinite(limit)) return fallback
  return Math.min(max, Math.max(1, Math.trunc(limit)))
}

export interface UpdateSpec {
  table: TableName
  /** Column → value; `undefined` entries are skipped ("not provided"). Keys must be identifiers. */
  set: Record<string, SqlParam | undefined>
  whereColumn?: string
  whereValue: SqlParam
}

export interface UpdateStatement {
  sql: string
  params: SqlParam[]
  /** Columns actually written (excluding `touch` columns passed in `set`). */
  columns: string[]
}

/**
 * Builds `UPDATE <table> SET a = ?, b = ? WHERE id = ?` from a column map. Table and column
 * names are checked against the whitelist / identifier pattern; values are always bound.
 * Returns `null` when nothing but timestamps would be written.
 */
export function buildUpdate(spec: UpdateSpec, touchColumns: readonly string[] = ['updated_at']): UpdateStatement | null {
  if (!isTableName(spec.table)) throw new RangeError(`Unknown table "${String(spec.table)}"`)
  const whereColumn = spec.whereColumn ?? 'id'
  if (!isIdentifier(whereColumn)) throw new RangeError(`Invalid column "${whereColumn}"`)
  const assignments: string[] = []
  const params: SqlParam[] = []
  const columns: string[] = []
  for (const [column, value] of Object.entries(spec.set)) {
    if (value === undefined) continue
    if (!isIdentifier(column)) throw new RangeError(`Invalid column "${column}"`)
    assignments.push(`${column} = ?`)
    params.push(value)
    if (!touchColumns.includes(column)) columns.push(column)
  }
  if (columns.length === 0) return null
  params.push(spec.whereValue)
  return { sql: `UPDATE ${spec.table} SET ${assignments.join(', ')} WHERE ${whereColumn} = ?`, params, columns }
}

/**
 * Deletes the attachment metadata of a person's certificates and returns the ids it removed (so
 * the caller can delete the files). Run it before deleting the person: the foreign key cascades
 * to `certificate` but not to `attachment`.
 */
export async function deleteAttachmentsOfPersonRecords(tx: Executor, personId: string): Promise<string[]> {
  const owned = await tx.query<{ id: string }>(
    `SELECT id FROM attachment WHERE (owner_table = 'certificate' AND owner_id IN (SELECT id FROM certificate WHERE person_id = ?))
       OR (owner_table = 'person' AND owner_id = ?)`,
    [personId, personId],
  )
  const ids = owned.map((r) => r.id)
  await tx.run(`DELETE FROM attachment WHERE owner_table = 'certificate' AND owner_id IN (SELECT id FROM certificate WHERE person_id = ?)`, [personId])
  return ids
}

/**
 * Deletes attachment metadata owned by the given contracts and by their watch schedules. Run it
 * before deleting a person or ship: foreign keys cascade to those rows but not to `attachment`
 * (which references owners by table name), so their metadata would otherwise be orphaned.
 */
export async function deleteAttachmentsOfAssignments(tx: Executor, where: 'person_id' | 'ship_id', ownerId: string): Promise<void> {
  await tx.run(
    `DELETE FROM attachment WHERE owner_table = 'watch_schedule' AND owner_id IN (
       SELECT w.id FROM watch_schedule w JOIN ship_assignment a ON a.id = w.assignment_id WHERE a.${where} = ?)`,
    [ownerId],
  )
  await tx.run(`DELETE FROM attachment WHERE owner_table = 'ship_assignment' AND owner_id IN (SELECT id FROM ship_assignment WHERE ${where} = ?)`, [
    ownerId,
  ])
}

/** A stored enum value, or `fallback` when the row holds anything else (hand-edited, newer app). */
export function oneOf<T extends string>(values: readonly T[], value: unknown, fallback: T): T {
  return (values as readonly unknown[]).includes(value) ? (value as T) : fallback
}

/** Owner tables of ship-record attachments (Phase 3); every one has a `ship_id` column. */
export const SHIP_RECORD_OWNER_TABLES = ['lsa_item', 'checklist_record_item', 'defect', 'ship_certificate'] as const

/**
 * Deletes the attachment metadata of a ship's register (equipment photos, checklist and defect
 * photos, certificate scans) and returns the removed ids so the caller can delete the files. Run
 * it before deleting the ship: the foreign keys cascade to those rows but not to `attachment`.
 */
export async function deleteAttachmentsOfShipRecords(tx: Executor, shipId: string): Promise<string[]> {
  const ids: string[] = []
  for (const table of SHIP_RECORD_OWNER_TABLES) {
    const where = `owner_table = '${table}' AND owner_id IN (SELECT id FROM ${table} WHERE ship_id = ?)`
    ids.push(...(await tx.query<{ id: string }>(`SELECT id FROM attachment WHERE ${where}`, [shipId])).map((r) => r.id))
    await tx.run(`DELETE FROM attachment WHERE ${where}`, [shipId])
  }
  return ids
}

/** Inserts a domain row object (snake_case keys from a `*ToRow` mapper). Column names come from code, never input. */
export async function insertRow(tx: Executor, table: TableName, row: object): Promise<void> {
  if (!isTableName(table)) throw new RangeError(`Unknown table "${String(table)}"`)
  const entries = Object.entries(row)
  for (const [name] of entries) if (!isIdentifier(name)) throw new RangeError(`Invalid column "${name}"`)
  await tx.run(`INSERT INTO ${table} (${entries.map(([n]) => n).join(', ')}) VALUES (${entries.map(() => '?').join(', ')})`, entries.map(([, v]) => v as SqlParam))
}
