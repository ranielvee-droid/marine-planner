/**
 * Opens the app database (docs/architecture.md §3 step 2b, §4):
 * - CapacitorDatabase when running natively, or on the web once the `jeep-sqlite` custom
 *   element is defined (the shell's `initPlatform()` does that before calling `openDatabase`);
 * - otherwise the sql.js fallback with its image persisted to IndexedDB.
 * Then `PRAGMA foreign_keys = ON` and `migrate()`.
 */
import { Capacitor } from '@capacitor/core'
import { reportError, reportWarning } from '@/data/platform/errorReporting'
import { DatabaseError } from '@/domain/errors'
import { nowIso } from '@/domain/ids'
import { DEFAULT_DB_NAME, type Database } from './Database'
import { type EncryptionMode, openCapacitorDatabase } from './capacitor'
import { migrate } from './migrations'
import { SQLJS_WASM_FILE, type SqlJsDatabase, createSqlJsDatabase, loadNodeWasmBinary } from './sqljs'
import { loadSqlJsImage, saveSqlJsImage } from './sqljsIdb'

export interface OpenDatabaseOptions {
  name?: string
  encrypted?: boolean
  mode?: EncryptionMode
  /** sql.js fallback only: where `sql-wasm.wasm` is served from. */
  wasmLocateFile?: (file: string) => string
  /**
   * `auto` (default): Capacitor when native or when the jeep-sqlite element is defined, else
   * sql.js. `sqljs`: always the sql.js fallback on the web (pass `initPlatform()`'s `backend`
   * here, so a jeep-sqlite that failed to start is not used). Ignored on native.
   */
  backend?: 'auto' | 'sqljs'
}

export function shouldUseCapacitor(): boolean {
  if (Capacitor.isNativePlatform()) return true
  return typeof customElements !== 'undefined' && customElements.get('jeep-sqlite') !== undefined
}

/** URL of the bundled wasm for the browser fallback (`public/assets/sql-wasm.wasm`). */
export function defaultWasmLocateFile(file: string): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/'
  const name = file.endsWith('.wasm') ? SQLJS_WASM_FILE : file
  return `${base.endsWith('/') ? base : `${base}/`}assets/${name}`
}

/** Enables foreign keys and brings the schema to the latest version. */
export async function prepareDatabase<T extends Database>(db: T): Promise<T> {
  try {
    await db.exec('PRAGMA foreign_keys = ON')
    await migrate(db)
    return db
  } catch (err) {
    await db.close().catch(() => undefined)
    throw err
  }
}

export async function openDatabase(options: OpenDatabaseOptions = {}): Promise<Database> {
  const name = options.name ?? DEFAULT_DB_NAME
  if (Capacitor.isNativePlatform() || (options.backend !== 'sqljs' && shouldUseCapacitor())) {
    const db = await openCapacitorDatabase({ name, encrypted: options.encrypted, mode: options.mode })
    return prepareDatabase(db)
  }
  // Emergency fallback: in-memory sql.js; the image is written to IndexedDB after each write.
  const image = await loadSqlJsImage(name).catch((err: unknown) => {
    reportWarning(err, { source: 'db.open', step: 'load-sqljs-image' })
    return null
  })
  const locateFile = options.wasmLocateFile ?? defaultWasmLocateFile
  const persist = { save: (bytes: Uint8Array) => saveSqlJsImage(name, bytes) }
  const opened: SqlJsDatabase | null = await createSqlJsDatabase({ locateFile, data: image ?? undefined, persist }).catch((err: unknown) => {
    if (!image) throw err
    return null
  })
  if (opened && (!image || (await isReadable(opened)))) return prepareDatabase(opened)
  // A damaged image would otherwise stop the app from starting. Keep it aside (never
  // overwrite it) and start with an empty database; the user can restore a backup.
  const damaged = image ?? new Uint8Array(0)
  const asideName = `${name}.unreadable-${nowIso()}`
  await opened?.close().catch(() => undefined)
  await saveSqlJsImage(asideName, damaged)
  reportError(new DatabaseError('The stored browser database could not be read; started empty'), {
    source: 'db.open',
    keptAs: asideName,
    sizeBytes: damaged.byteLength,
  })
  return prepareDatabase(await createSqlJsDatabase({ locateFile, persist }))
}

/** False when the bytes are not a readable SQLite database (truncated, tampered, random). */
async function isReadable(db: Database): Promise<boolean> {
  try {
    await db.query('SELECT COUNT(*) AS n FROM sqlite_master')
    return true
  } catch {
    return false
  }
}

/** In-memory sql.js database with foreign keys on and the latest schema, for tests. */
export async function openTestDatabase(): Promise<SqlJsDatabase> {
  const db = await createSqlJsDatabase({ wasmBinary: await loadNodeWasmBinary() })
  return prepareDatabase(db)
}
