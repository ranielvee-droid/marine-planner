import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { capSQLiteChanges, capSQLiteResult, DBSQLiteValues } from '@capacitor-community/sqlite'
import { DatabaseError } from '@/domain/errors'
import { CapacitorDatabase, type ConnectionLike, type SqliteLike, openCapacitorDatabase } from './capacitor'

interface Call {
  method: string
  args: unknown[]
}

function fakeConnection(overrides: Partial<ConnectionLike> = {}) {
  const calls: Call[] = []
  const record = (method: string, ...args: unknown[]) => calls.push({ method, args })
  const changes = (n: number, lastId?: number): capSQLiteChanges => ({ changes: { changes: n, lastId } })
  const conn: ConnectionLike = {
    open: vi.fn(async () => record('open')),
    close: vi.fn(async () => record('close')),
    execute: vi.fn(async (statements: string, transaction?: boolean) => {
      record('execute', statements, transaction)
      return changes(0)
    }),
    run: vi.fn(async (statement: string, values?: unknown[], transaction?: boolean) => {
      record('run', statement, values, transaction)
      return changes(1, /^\s*INSERT/i.test(statement) ? 42 : 0)
    }),
    query: vi.fn(async (statement: string, values?: unknown[]): Promise<DBSQLiteValues> => {
      record('query', statement, values)
      if (statement.includes('user_version')) return { values: [{ user_version: 3 }] }
      return { values: [{ id: 'a', name: 'Ship' }] }
    }),
    beginTransaction: vi.fn(async () => {
      record('beginTransaction')
      return changes(0)
    }),
    commitTransaction: vi.fn(async () => {
      record('commitTransaction')
      return changes(0)
    }),
    rollbackTransaction: vi.fn(async () => {
      record('rollbackTransaction')
      return changes(0)
    }),
    isDBOpen: vi.fn(async (): Promise<capSQLiteResult> => ({ result: true })),
    ...overrides,
  }
  return { conn, calls }
}

function fakeSqlite(overrides: Partial<SqliteLike> = {}) {
  const sqlite: SqliteLike = {
    checkConnectionsConsistency: vi.fn(async () => ({ result: true })),
    isConnection: vi.fn(async () => ({ result: false })),
    retrieveConnection: vi.fn(async () => {
      throw new Error('not expected')
    }),
    createConnection: vi.fn(async () => {
      throw new Error('not expected')
    }),
    closeConnection: vi.fn(async () => undefined),
    saveToStore: vi.fn(async () => undefined),
    ...overrides,
  }
  return sqlite
}

describe('CapacitorDatabase', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('maps run/query results and uses run(sql, values, true) outside a transaction', async () => {
    const { conn, calls } = fakeConnection()
    const db = new CapacitorDatabase({ connection: conn, sqlite: fakeSqlite(), name: 'seafarer', platform: 'android' })
    const inserted = await db.run('INSERT INTO ship (id) VALUES (?)', ['a'])
    expect(inserted).toEqual({ changes: 1, lastId: 42 })
    const updated = await db.run('UPDATE ship SET name = ? WHERE id = ?', ['x', 'a'])
    expect(updated).toEqual({ changes: 1 })
    expect(calls.filter((c) => c.method === 'run').map((c) => c.args[2])).toEqual([true, true])
    expect(await db.query('SELECT * FROM ship')).toEqual([{ id: 'a', name: 'Ship' }])
    expect(await db.getUserVersion()).toBe(3)
    expect(db.kind).toBe('capacitor')
  })

  it('exec() never asks the plugin for an implicit transaction (PRAGMAs must take effect)', async () => {
    const { conn, calls } = fakeConnection()
    const db = new CapacitorDatabase({ connection: conn, sqlite: fakeSqlite(), name: 'seafarer', platform: 'android' })
    await db.exec('PRAGMA foreign_keys = ON')
    await db.setUserVersion(4)
    expect(calls.map((c) => [c.method, c.args[0], c.args[1]])).toEqual([
      ['execute', 'PRAGMA foreign_keys = ON', false],
      ['execute', 'PRAGMA user_version = 4', false],
    ])
    await expect(db.setUserVersion(-2)).rejects.toBeInstanceOf(DatabaseError)
  })

  it('wraps writes in begin/commit with run(sql, values, false) and rolls back on failure', async () => {
    const { conn, calls } = fakeConnection()
    const db = new CapacitorDatabase({ connection: conn, sqlite: fakeSqlite(), name: 'seafarer', platform: 'android' })
    const out = await db.transaction(async (tx) => {
      await tx.run('INSERT INTO ship (id) VALUES (?)', ['b'])
      return 'ok'
    })
    expect(out).toBe('ok')
    expect(calls.map((c) => c.method)).toEqual(['beginTransaction', 'run', 'commitTransaction'])
    expect(calls[1]?.args[2]).toBe(false)
    calls.length = 0
    await expect(
      db.transaction(async (tx) => {
        await tx.run('DELETE FROM ship')
        throw new Error('nope')
      }),
    ).rejects.toThrow('nope')
    expect(calls.map((c) => c.method)).toEqual(['beginTransaction', 'run', 'rollbackTransaction'])
    expect(db.inTransaction).toBe(false)
  })

  it('rejects nested transactions and surfaces plugin errors as DatabaseError', async () => {
    const { conn } = fakeConnection({
      query: vi.fn(async () => {
        throw 'query: no such table: nope' // the plugin often rejects with plain strings
      }),
    })
    const db = new CapacitorDatabase({ connection: conn, sqlite: fakeSqlite(), name: 'seafarer', platform: 'android' })
    await db.transaction(async () => {
      await expect(db.transaction(async () => undefined)).rejects.toThrow(/already active/)
    })
    await expect(db.query('SELECT * FROM nope')).rejects.toMatchObject({ name: 'DatabaseError', message: expect.stringContaining('no such table') })
  })

  it('on web, debounces saveToStore after writes and flushes on close', async () => {
    const { conn } = fakeConnection()
    const sqlite = fakeSqlite()
    const db = new CapacitorDatabase({ connection: conn, sqlite, name: 'seafarer', platform: 'web' })
    await db.run('INSERT INTO ship (id) VALUES (?)', ['a'])
    await db.run('INSERT INTO ship (id) VALUES (?)', ['b'])
    expect(sqlite.saveToStore).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(299)
    expect(sqlite.saveToStore).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(sqlite.saveToStore).toHaveBeenCalledTimes(1)
    expect(sqlite.saveToStore).toHaveBeenCalledWith('seafarer')
    await db.run('DELETE FROM ship')
    await db.close()
    expect(sqlite.saveToStore).toHaveBeenCalledTimes(2)
    expect(sqlite.closeConnection).toHaveBeenCalledWith('seafarer', false)
    await expect(db.run('SELECT 1')).rejects.toThrow(/closed/)
  })

  it('on web, never saves in the middle of a transaction', async () => {
    const { conn } = fakeConnection()
    const sqlite = fakeSqlite()
    const db = new CapacitorDatabase({ connection: conn, sqlite, name: 'seafarer', platform: 'web', saveDebounceMs: 10 })
    await db.transaction(async (tx) => {
      await tx.run('INSERT INTO ship (id) VALUES (?)', ['a'])
      await vi.advanceTimersByTimeAsync(50)
      expect(sqlite.saveToStore).not.toHaveBeenCalled()
    })
    await vi.advanceTimersByTimeAsync(50)
    expect(sqlite.saveToStore).toHaveBeenCalledTimes(1)
  })

  it('on Android, never calls saveToStore', async () => {
    const { conn } = fakeConnection()
    const sqlite = fakeSqlite()
    const db = new CapacitorDatabase({ connection: conn, sqlite, name: 'seafarer', platform: 'android' })
    await db.run('INSERT INTO ship (id) VALUES (?)', ['a'])
    await vi.advanceTimersByTimeAsync(1000)
    await db.close()
    expect(sqlite.saveToStore).not.toHaveBeenCalled()
  })
})

describe('openCapacitorDatabase', () => {
  it('creates a connection when none exists and opens it', async () => {
    const { conn } = fakeConnection({ isDBOpen: vi.fn(async () => ({ result: false })) })
    const sqlite = fakeSqlite({ createConnection: vi.fn(async () => conn as never) })
    const db = await openCapacitorDatabase({ name: 'seafarer' }, { sqlite, platform: 'android' })
    expect(sqlite.checkConnectionsConsistency).toHaveBeenCalled()
    expect(sqlite.createConnection).toHaveBeenCalledWith('seafarer', false, 'no-encryption', 1, false)
    expect(conn.open).toHaveBeenCalledTimes(1)
    expect(db.name).toBe('seafarer')
  })

  it('reuses an existing consistent connection without reopening it', async () => {
    const { conn } = fakeConnection()
    const sqlite = fakeSqlite({
      isConnection: vi.fn(async () => ({ result: true })),
      retrieveConnection: vi.fn(async () => conn as never),
    })
    await openCapacitorDatabase({}, { sqlite, platform: 'android' })
    expect(sqlite.retrieveConnection).toHaveBeenCalledWith('seafarer', false)
    expect(sqlite.createConnection).not.toHaveBeenCalled()
    expect(conn.open).not.toHaveBeenCalled()
  })

  it('uses the secret mode for encrypted databases', async () => {
    const { conn } = fakeConnection()
    const sqlite = fakeSqlite({ createConnection: vi.fn(async () => conn as never) })
    await openCapacitorDatabase({ encrypted: true }, { sqlite, platform: 'android' })
    expect(sqlite.createConnection).toHaveBeenCalledWith('seafarer', true, 'secret', 1, false)
    await openCapacitorDatabase({ encrypted: true, mode: 'encryption' }, { sqlite, platform: 'android' })
    expect(sqlite.createConnection).toHaveBeenLastCalledWith('seafarer', true, 'encryption', 1, false)
  })
})
