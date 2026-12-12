/**
 * `Database` over @capacitor-community/sqlite (docs/architecture.md §4.1):
 * SQLite/SQLCipher on Android, jeep-sqlite (sql.js + IndexedDB) on the web.
 *
 * Connection handling follows the plugin's documented pattern: `checkConnectionsConsistency()`,
 * reuse via `isConnection()`/`retrieveConnection()`, else `createConnection(name, encrypted,
 * mode, 1, false)`, then `open()`. Writes inside `transaction()` use `run(sql, values, false)`
 * between explicit begin/commit/rollback; single writes outside use `run(sql, values, true)`.
 * On the web every write schedules `saveToStore(name)` (debounced 300 ms, flushed on pagehide
 * and when the page is hidden). Encryption helpers are Android-only: verify on device.
 */
import { Capacitor } from '@capacitor/core'
import {
  CapacitorSQLite,
  SQLiteConnection,
  type ISQLiteConnection,
  type ISQLiteDBConnection,
} from '@capacitor-community/sqlite'
import { DatabaseError } from '@/domain/errors'
import {
  DEFAULT_DB_NAME,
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

/** Plugin connection modes ("decryption" and "wrongsecret" exist too; not used here). */
export type EncryptionMode = 'no-encryption' | 'encryption' | 'secret'

export interface CapacitorDatabaseOptions {
  name?: string
  encrypted?: boolean
  /** Defaults to `secret` when encrypted, else `no-encryption`. Use `encryption` once to encrypt an existing DB. */
  mode?: EncryptionMode
  version?: number
}

/** The subset of SQLiteDBConnection this class uses (tests pass a fake). */
export type ConnectionLike = Pick<
  ISQLiteDBConnection,
  'open' | 'close' | 'execute' | 'run' | 'query' | 'beginTransaction' | 'commitTransaction' | 'rollbackTransaction' | 'isDBOpen'
>

/** The subset of SQLiteConnection this module uses (tests pass a fake). */
export type SqliteLike = Pick<
  ISQLiteConnection,
  'checkConnectionsConsistency' | 'isConnection' | 'retrieveConnection' | 'createConnection' | 'closeConnection' | 'saveToStore'
>

export interface CapacitorDatabaseDeps {
  connection: ConnectionLike
  sqlite: SqliteLike
  name: string
  /** `Capacitor.getPlatform()` unless given (tests). */
  platform?: string
  saveDebounceMs?: number
  onSaveError?: (err: unknown) => void
  /** How long a call waits for another caller's transaction before failing (default 10 s). */
  lockTimeoutMs?: number
}

let sharedSqlite: SQLiteConnection | null = null

/** The process-wide SQLiteConnection wrapper around the plugin. */
export function getSqliteConnection(): SQLiteConnection {
  if (!sharedSqlite) sharedSqlite = new SQLiteConnection(CapacitorSQLite)
  return sharedSqlite
}

function describe(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  if (err && typeof err === 'object' && 'message' in err) return String((err as { message: unknown }).message)
  return String(err)
}

function wrap(err: unknown, sql: string): DatabaseError {
  if (err instanceof DatabaseError) return err
  const snippet = sql.replace(/\s+/g, ' ').trim().slice(0, 120)
  return new DatabaseError(`${describe(err)} [sql: ${snippet}]`, err, { sql: snippet })
}

/** A value as sent over the plugin bridge (JSON): BLOBs travel as arrays of byte values. */
export type BridgeValue = string | number | null | number[]

/**
 * The bridge serialises arguments as JSON, where a `Uint8Array` would become an index-keyed
 * object. BLOBs are therefore sent as plain byte arrays (sql.js under jeep-sqlite binds arrays
 * as BLOBs too). Verify on device before storing BLOBs; Phase 1 stores none.
 */
export function toValues(params: SqlParam[]): BridgeValue[] {
  return params.map((p) => (p instanceof Uint8Array ? Array.from(p) : p))
}

export class CapacitorDatabase implements Database {
  readonly kind = 'capacitor' as const
  readonly name: string
  private readonly conn: ConnectionLike
  private readonly sqlite: SqliteLike
  private readonly saver: SaveScheduler | null
  private readonly tx: Transaction
  private readonly lock: OperationLock
  private txActive = false
  private closed = false

  constructor(deps: CapacitorDatabaseDeps) {
    this.conn = deps.connection
    this.sqlite = deps.sqlite
    this.name = deps.name
    this.lock = new OperationLock(deps.lockTimeoutMs)
    const platform = deps.platform ?? Capacitor.getPlatform()
    this.saver =
      platform === 'web'
        ? new SaveScheduler({
            save: () => this.sqlite.saveToStore(this.name),
            debounceMs: deps.saveDebounceMs ?? 300,
            canSave: () => !this.txActive && !this.closed,
            onError: deps.onSaveError ?? ((err) => console.error('[CapacitorDatabase] saveToStore failed', err)),
          })
        : null
    // Statements inside a transaction bypass the lock (the transaction holds it).
    this.tx = {
      run: (sql, params) => this.runNow(sql, params),
      query: (sql, params) => this.queryNow(sql, params),
      exec: (sql) => this.execNow(sql),
    }
  }

  private assertOpen(): void {
    if (this.closed) throw new DatabaseError('Database is closed')
  }

  private markWritten(): void {
    this.saver?.schedule()
  }

  /** Multiple statements / DDL / PRAGMA. Never wrapped by the plugin (PRAGMAs need that). */
  async exec(sql: string): Promise<void> {
    return this.lock.run(() => this.execNow(sql), 'exec()')
  }

  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    return this.lock.run(() => this.runNow(sql, params), 'run()')
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return this.lock.run(() => this.queryNow<T>(sql, params), 'query()')
  }

  private async execNow(sql: string): Promise<void> {
    this.assertOpen()
    try {
      await this.conn.execute(sql, false)
    } catch (err) {
      throw wrap(err, sql)
    }
    this.markWritten()
  }

  private async runNow(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    this.assertOpen()
    try {
      const res = await this.conn.run(sql, toValues(params), !this.txActive)
      const result: RunResult = { changes: Math.max(0, res.changes?.changes ?? 0) }
      const lastId = res.changes?.lastId
      if (isInsertStatement(sql) && typeof lastId === 'number' && lastId >= 0) result.lastId = lastId
      this.markWritten()
      return result
    } catch (err) {
      throw wrap(err, sql)
    }
  }

  private async queryNow<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    this.assertOpen()
    try {
      const res = await this.conn.query(sql, toValues(params))
      return (res.values ?? []) as T[]
    } catch (err) {
      throw wrap(err, sql)
    }
  }

  /**
   * begin/commit (rollback when `fn` throws). Calls from other callers wait until it ends.
   * Inside `fn`, use only `tx`: a call through the database itself would wait for this
   * transaction and fails after the lock timeout.
   */
  async transaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.lock.run(async () => {
      this.assertOpen()
      if (this.txActive) throw new DatabaseError('transaction(): a transaction is already active on this connection')
      this.txActive = true
      try {
        await this.conn.beginTransaction()
      } catch (err) {
        this.txActive = false
        throw wrap(err, 'BEGIN')
      }
      try {
        const result = await fn(this.tx)
        try {
          await this.conn.commitTransaction()
        } catch (err) {
          throw wrap(err, 'COMMIT')
        }
        return result
      } catch (err) {
        try {
          await this.conn.rollbackTransaction()
        } catch (rollbackErr) {
          console.error('[CapacitorDatabase] rollback failed', rollbackErr)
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

  get inTransaction(): boolean {
    return this.txActive
  }

  /** Web only: writes the store now instead of waiting for the debounce. */
  async flushSave(): Promise<void> {
    await this.saver?.flush()
  }

  /** Waits for running operations, saves (web) and closes the plugin connection. Idempotent. */
  async close(): Promise<void> {
    await this.lock.run(async () => {
      if (this.closed) return
      await this.saver?.flush()
      this.closed = true
      this.saver?.dispose()
      await this.sqlite.closeConnection(this.name, false)
    }, 'close()')
  }
}

export interface OpenCapacitorDeps {
  sqlite?: SqliteLike
  platform?: string
}

/** Opens (or reuses) the plugin connection and wraps it. Does not run migrations. */
export async function openCapacitorDatabase(options: CapacitorDatabaseOptions = {}, deps: OpenCapacitorDeps = {}): Promise<CapacitorDatabase> {
  const name = options.name ?? DEFAULT_DB_NAME
  const encrypted = options.encrypted ?? false
  const mode: EncryptionMode = options.mode ?? (encrypted ? 'secret' : 'no-encryption')
  const sqlite = deps.sqlite ?? getSqliteConnection()

  const consistent = (await sqlite.checkConnectionsConsistency()).result ?? false
  const exists = (await sqlite.isConnection(name, false)).result ?? false
  const connection: ConnectionLike =
    consistent && exists
      ? await sqlite.retrieveConnection(name, false)
      : await sqlite.createConnection(name, encrypted, mode, options.version ?? 1, false)

  const isOpen = (await connection.isDBOpen()).result ?? false
  if (!isOpen) await connection.open()

  return new CapacitorDatabase({ connection, sqlite, name, platform: deps.platform })
}

/**
 * Android-only encryption helpers (SQLCipher). Flow: `setEncryptionSecret(secret)` once, then
 * reopen with `mode: 'encryption'` to encrypt an existing database, afterwards `mode: 'secret'`.
 * Web returns false / rejects; the security module guards with `Capacitor.isNativePlatform()`.
 */
export const capacitorEncryption = {
  async isSecretStored(): Promise<boolean> {
    return (await getSqliteConnection().isSecretStored()).result ?? false
  },
  async setEncryptionSecret(secret: string): Promise<void> {
    await getSqliteConnection().setEncryptionSecret(secret)
  },
  async changeEncryptionSecret(secret: string, oldSecret: string): Promise<void> {
    await getSqliteConnection().changeEncryptionSecret(secret, oldSecret)
  },
  async clearEncryptionSecret(): Promise<void> {
    await getSqliteConnection().clearEncryptionSecret()
  },
  async isDatabaseEncrypted(name: string = DEFAULT_DB_NAME): Promise<boolean> {
    return (await getSqliteConnection().isDatabaseEncrypted(name)).result ?? false
  },
  async closeConnection(name: string = DEFAULT_DB_NAME): Promise<void> {
    await getSqliteConnection().closeConnection(name, false)
  },
}
