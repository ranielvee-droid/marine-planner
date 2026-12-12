/**
 * Database contract (docs/architecture.md §4.1). Two implementations exist:
 * `SqlJsDatabase` (sql.js; Vitest and the emergency web fallback) and
 * `CapacitorDatabase` (@capacitor-community/sqlite on Android and jeep-sqlite on the web).
 *
 * Rules: positional `?` params only; ISO strings for dates; INTEGER 0/1 for booleans; JSON in
 * TEXT columns named `*_json`; `id TEXT PRIMARY KEY` from `domain/ids.ts`; every row has
 * `created_at`, `updated_at`.
 */

export interface RunResult {
  changes: number
  /** rowid of the inserted row (INSERT statements only). */
  lastId?: number
}

export type SqlParam = string | number | null | Uint8Array

export interface Database {
  readonly kind: 'sqljs' | 'capacitor'
  /** Multiple statements, DDL. Never wrapped in an implicit transaction (PRAGMAs work). */
  exec(sql: string): Promise<void>
  /** Single write. */
  run(sql: string, params?: SqlParam[]): Promise<RunResult>
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>
  /**
   * BEGIN … COMMIT/ROLLBACK around `fn`. Every call on one connection is serialised: other
   * callers' run/query/exec/transaction wait until this transaction ends (they never join it).
   * Inside `fn` use only `tx`; a call through the database itself (a nested transaction) waits
   * for the transaction it is inside and fails with a clear DatabaseError after the lock timeout.
   */
  transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T>
  getUserVersion(): Promise<number>
  setUserVersion(v: number): Promise<void>
  close(): Promise<void>
}

export type Transaction = Pick<Database, 'run' | 'query' | 'exec'>

/** True for a non-negative integer schema version (PRAGMA user_version cannot take `?` params). */
export function isValidUserVersion(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 2_147_483_647
}

/** Reads the first row's first column as a number (used for PRAGMA and COUNT queries). */
export function firstNumber(rows: Record<string, unknown>[], fallback = 0): number {
  const row = rows[0]
  if (!row) return fallback
  const value = Object.values(row)[0]
  return typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : fallback
}

/** True for statements that insert a row, i.e. where `lastId` is meaningful. */
export function isInsertStatement(sql: string): boolean {
  return /^\s*(?:INSERT|REPLACE)\b/i.test(sql)
}

/** Database name on every platform (docs/architecture.md §4.1). */
export const DEFAULT_DB_NAME = 'seafarer'
