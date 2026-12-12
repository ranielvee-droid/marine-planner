/**
 * Opens the app database (docs/architecture.md §3 step 2b, §4):
 * - CapacitorDatabase when running natively, or on the web once the `jeep-sqlite` custom
 *   element is defined (the shell's `initPlatform()` does that before calling `openDatabase`);
 * - otherwise the sql.js fallback with its image persisted to IndexedDB.
 * Then `PRAGMA foreign_keys = ON` and `migrate()`.
 */
import { Capacitor } from '@capacitor/core'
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
  if (shouldUseCapacitor()) {
    const db = await openCapacitorDatabase({ name, encrypted: options.encrypted, mode: options.mode })
    return prepareDatabase(db)
  }
  // Emergency fallback: in-memory sql.js; the image is written to IndexedDB after each write.
  const image = await loadSqlJsImage(name).catch((err: unknown) => {
    console.warn('[openDatabase] could not read the stored sql.js image', err)
    return null
  })
  const db = await createSqlJsDatabase({
    locateFile: options.wasmLocateFile ?? defaultWasmLocateFile,
    data: image ?? undefined,
    persist: { save: (bytes) => saveSqlJsImage(name, bytes) },
  })
  return prepareDatabase(db)
}

/** In-memory sql.js database with foreign keys on and the latest schema, for tests. */
export async function openTestDatabase(): Promise<SqlJsDatabase> {
  const db = await createSqlJsDatabase({ wasmBinary: await loadNodeWasmBinary() })
  return prepareDatabase(db)
}
