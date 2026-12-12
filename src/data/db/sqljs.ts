/**
 * `Database` over sql.js (docs/architecture.md §4.1). Used by Vitest and as the emergency web
 * fallback when the jeep-sqlite element is unavailable. The database lives in memory; callers
 * persist it with `export()` (the fallback stores the image in IndexedDB after every write).
 */
import type initSqlJs from 'sql.js'
import { DatabaseError } from '@/domain/errors'
import {
  type Database,
  type RunResult,
  type SqlParam,
  type Transaction,
  firstNumber,
  isInsertStatement,
  isValidUserVersion,
} from './Database'
import { OperationLock } from './opLock'
import { SaveScheduler } from './saveScheduler'

type SqlJsStatic = initSqlJs.SqlJsStatic
type SqlJsDb = initSqlJs.Database

export interface SqlJsLoadOptions {
  /** The compiled `sql-wasm.wasm` bytes (Node tests read them from node_modules). */
  wasmBinary?: ArrayBuffer | Uint8Array
  /** Where the browser fetches `sql-wasm.wasm` from (default `/assets/sql-wasm.wasm`). */
  locateFile?: (file: string) => string
}

export interface SqlJsPersistOptions {
  /** Receives the full database image after writes (debounced). */
  save: (image: Uint8Array) => Promise<void>
  debounceMs?: number
  onError?: (err: unknown) => void
}

export interface SqlJsDatabaseOptions extends SqlJsLoadOptions {
  /** An existing database image to open; omit for an empty database. */
  data?: Uint8Array | null
  persist?: SqlJsPersistOptions
  /** How long a call waits for another caller's transaction before failing (default 10 s). */
  lockTimeoutMs?: number
}

/** Served path of the wasm copied to `public/assets/` (the browser fallback). */
export const SQLJS_WASM_FILE = 'sql-wasm.wasm'

let sqlJsPromise: Promise<SqlJsStatic> | null = null

function toArrayBuffer(bytes: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (bytes instanceof Uint8Array) {
    const copy = new Uint8Array(bytes.byteLength)
    copy.set(bytes)
    return copy.buffer
  }
  return bytes
}

/**
 * Loads and caches the sql.js module. The first call's options win: there is one wasm per
 * process, however it was located.
 */
export async function loadSqlJs(options: SqlJsLoadOptions = {}): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = (async () => {
      const imported = (await import('sql.js')) as unknown
      const candidate = imported as { default?: unknown }
      const init = (typeof imported === 'function' ? imported : candidate.default) as typeof initSqlJs | undefined
      if (typeof init !== 'function') throw new DatabaseError('sql.js did not export an initialiser')
      const config: initSqlJs.SqlJsConfig = {}
      if (options.wasmBinary) config.wasmBinary = toArrayBuffer(options.wasmBinary)
      const locate = options.locateFile
      if (locate) config.locateFile = (file: string) => locate(file)
      return init(config)
    })().catch((err: unknown) => {
      sqlJsPromise = null
      throw err
    })
  }
  return sqlJsPromise
}

/**
 * Reads `sql.js/dist/sql-wasm.wasm` from node_modules. Only for Node (Vitest); the module
 * specifiers are opaque to Vite so the browser bundle does not try to include Node built-ins.
 */
export async function loadNodeWasmBinary(): Promise<Uint8Array> {
  const moduleSpecifier = 'node:module'
  const fsSpecifier = 'node:fs'
  const nodeModule = (await import(/* @vite-ignore */ moduleSpecifier)) as {
    createRequire(url: string): { resolve(id: string): string }
  }
  const fs = (await import(/* @vite-ignore */ fsSpecifier)) as { readFileSync(path: string): Uint8Array }
  const wasmPath = nodeModule.createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm')
  return new Uint8Array(fs.readFileSync(wasmPath))
}

function describe(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function wrap(err: unknown, sql: string): DatabaseError {
  if (err instanceof DatabaseError) return err
  const snippet = sql.replace(/\s+/g, ' ').trim().slice(0, 120)
  return new DatabaseError(`${describe(err)} [sql: ${snippet}]`, err, { sql: snippet })
}

export class SqlJsDatabase implements Database {
  readonly kind = 'sqljs' as const
  private db: SqlJsDb | null
  private txActive = false
  private readonly saver: SaveScheduler | null
  private readonly tx: Transaction
  private readonly lock: OperationLock

  constructor(db: SqlJsDb, persist?: SqlJsPersistOptions, options: { lockTimeoutMs?: number } = {}) {
    this.db = db
    this.lock = new OperationLock(options.lockTimeoutMs)
    this.saver = persist
      ? new SaveScheduler({
          save: async () => {
            await persist.save(this.export())
          },
          debounceMs: persist.debounceMs ?? 300,
          canSave: () => !this.txActive && this.db !== null,
          onError: persist.onError,
        })
      : null
    // Statements inside a transaction bypass the lock (the transaction holds it).
    this.tx = {
      run: async (sql, params) => this.runNow(sql, params),
      query: async (sql, params) => this.queryNow(sql, params),
      exec: async (sql) => this.execNow(sql),
    }
  }

  private get handle(): SqlJsDb {
    if (!this.db) throw new DatabaseError('Database is closed')
    return this.db
  }

  private markWritten(): void {
    this.saver?.schedule()
  }

  async exec(sql: string): Promise<void> {
    return this.lock.run(async () => this.execNow(sql), 'exec()')
  }

  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    return this.lock.run(async () => this.runNow(sql, params), 'run()')
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return this.lock.run(async () => this.queryNow<T>(sql, params), 'query()')
  }

  private execNow(sql: string): void {
    const db = this.handle
    try {
      db.exec(sql)
    } catch (err) {
      throw wrap(err, sql)
    }
    this.markWritten()
  }

  private runNow(sql: string, params: SqlParam[] = []): RunResult {
    const db = this.handle
    try {
      db.run(sql, params)
      const result: RunResult = { changes: db.getRowsModified() }
      if (isInsertStatement(sql)) {
        result.lastId = firstNumber(db.exec('SELECT last_insert_rowid()').flatMap((r) => r.values.map((v) => ({ id: v[0] }))))
      }
      this.markWritten()
      return result
    } catch (err) {
      throw wrap(err, sql)
    }
  }

  private queryNow<T>(sql: string, params: SqlParam[] = []): T[] {
    const db = this.handle
    let stmt: initSqlJs.Statement | null = null
    try {
      stmt = db.prepare(sql)
      stmt.bind(params)
      const rows: T[] = []
      while (stmt.step()) rows.push(stmt.getAsObject() as T)
      return rows
    } catch (err) {
      throw wrap(err, sql)
    } finally {
      stmt?.free()
    }
  }

  /**
   * Runs `fn` inside BEGIN … COMMIT (ROLLBACK when it throws). Calls from other callers wait
   * until it ends. Inside `fn`, use only `tx`: a call through the database itself would wait
   * for this transaction and fails after the lock timeout.
   */
  async transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.lock.run(async () => {
      if (this.txActive) throw new DatabaseError('transaction(): a transaction is already active on this connection')
      const db = this.handle
      this.txActive = true
      try {
        db.exec('BEGIN')
      } catch (err) {
        this.txActive = false
        throw wrap(err, 'BEGIN')
      }
      try {
        const result = await fn(this.tx)
        try {
          db.exec('COMMIT')
        } catch (err) {
          throw wrap(err, 'COMMIT')
        }
        return result
      } catch (err) {
        try {
          db.exec('ROLLBACK')
        } catch {
          // SQLite may already have rolled back (e.g. after a constraint failure); nothing to do.
        }
        throw err
      } finally {
        this.txActive = false
        this.markWritten()
      }
    }, 'transaction()')
  }

  async getUserVersion(): Promise<number> {
    return firstNumber(await this.query('PRAGMA user_version'))
  }

  async setUserVersion(v: number): Promise<void> {
    if (!isValidUserVersion(v)) throw new DatabaseError(`Invalid schema version ${String(v)}`)
    await this.exec(`PRAGMA user_version = ${v}`)
  }

  /** True while `transaction()` is running. */
  get inTransaction(): boolean {
    return this.txActive
  }

  /**
   * The database file as bytes. sql.js closes and reopens the connection to produce the image,
   * which resets connection-level PRAGMAs, so `foreign_keys` is restored afterwards.
   */
  export(): Uint8Array {
    const db = this.handle
    if (this.txActive) throw new DatabaseError('export(): cannot export while a transaction is active')
    const fkOn = firstNumber(db.exec('PRAGMA foreign_keys').flatMap((r) => r.values.map((v) => ({ v: v[0] })))) === 1
    const image = db.export()
    if (fkOn) db.exec('PRAGMA foreign_keys = ON')
    return image
  }

  /** Persists now (fallback mode); no-op without a persist option. */
  async flushSave(): Promise<void> {
    await this.saver?.flush()
  }

  /** Waits for running operations, saves (fallback mode) and closes. Idempotent. */
  async close(): Promise<void> {
    await this.lock.run(async () => {
      if (!this.db) return
      await this.saver?.flush()
      this.saver?.dispose()
      this.db.close()
      this.db = null
    }, 'close()')
  }
}

export async function createSqlJsDatabase(options: SqlJsDatabaseOptions = {}): Promise<SqlJsDatabase> {
  const SQL = await loadSqlJs({ wasmBinary: options.wasmBinary, locateFile: options.locateFile })
  const db = new SQL.Database(options.data ?? null)
  return new SqlJsDatabase(db, options.persist, { lockTimeoutMs: options.lockTimeoutMs })
}
