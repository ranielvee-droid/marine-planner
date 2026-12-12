import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { DatabaseError } from '@/domain/errors'
import { type SqlJsDatabase, createSqlJsDatabase, loadNodeWasmBinary } from './sqljs'

let wasm: Uint8Array
const open: SqlJsDatabase[] = []

async function fresh(data?: Uint8Array): Promise<SqlJsDatabase> {
  const db = await createSqlJsDatabase({ wasmBinary: wasm, data })
  open.push(db)
  await db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, n INTEGER, blob BLOB)')
  return db
}

beforeAll(async () => {
  wasm = await loadNodeWasmBinary()
})

afterEach(async () => {
  for (const db of open.splice(0)) await db.close().catch(() => undefined)
})

describe('SqlJsDatabase', () => {
  it('runs writes with bound params and returns changes + lastId for inserts', async () => {
    const db = await fresh()
    const a = await db.run('INSERT INTO t (name, n) VALUES (?, ?)', ['Ñoño 船', 1])
    expect(a).toEqual({ changes: 1, lastId: 1 })
    const b = await db.run('INSERT INTO t (name, n) VALUES (?, ?)', ['two', 2])
    expect(b.lastId).toBe(2)
    const upd = await db.run('UPDATE t SET n = ? WHERE n > ?', [9, 0])
    expect(upd.changes).toBe(2)
    expect(upd.lastId).toBeUndefined()
    const none = await db.run('DELETE FROM t WHERE n = ?', [12345])
    expect(none.changes).toBe(0)
  })

  it('returns query rows as objects keyed by column name, with unicode and nulls intact', async () => {
    const db = await fresh()
    await db.run('INSERT INTO t (name, n) VALUES (?, ?)', ['Ñoño 船長', null])
    const rows = await db.query<{ id: number; name: string; n: number | null; alias: number }>('SELECT id, name, n, 7 AS alias FROM t')
    expect(rows).toEqual([{ id: 1, name: 'Ñoño 船長', n: null, alias: 7 }])
    expect(await db.query('SELECT * FROM t WHERE id = ?', [99])).toEqual([])
  })

  it('round-trips binary blobs', async () => {
    const db = await fresh()
    const bytes = new Uint8Array([0, 1, 2, 255])
    await db.run('INSERT INTO t (name, blob) VALUES (?, ?)', ['bin', bytes])
    const [row] = await db.query<{ blob: Uint8Array }>('SELECT blob FROM t')
    expect(Array.from(row?.blob ?? [])).toEqual([0, 1, 2, 255])
  })

  it('executes multi-statement SQL with exec()', async () => {
    const db = await fresh()
    await db.exec("INSERT INTO t (name) VALUES ('a'); INSERT INTO t (name) VALUES ('b');")
    expect(await db.query('SELECT COUNT(*) AS c FROM t')).toEqual([{ c: 2 }])
  })

  it('commits transactions and rolls back when the callback throws', async () => {
    const db = await fresh()
    const value = await db.transaction(async (tx) => {
      await tx.run('INSERT INTO t (name) VALUES (?)', ['kept'])
      return 42
    })
    expect(value).toBe(42)
    await expect(
      db.transaction(async (tx) => {
        await tx.run('INSERT INTO t (name) VALUES (?)', ['lost'])
        throw new Error('abort')
      }),
    ).rejects.toThrow('abort')
    expect(await db.query('SELECT name FROM t ORDER BY id')).toEqual([{ name: 'kept' }])
    expect(db.inTransaction).toBe(false)
  })

  it('rolls back when a statement inside the transaction fails', async () => {
    const db = await fresh()
    await expect(
      db.transaction(async (tx) => {
        await tx.run('INSERT INTO t (name) VALUES (?)', ['first'])
        await tx.run('INSERT INTO nope (x) VALUES (1)')
      }),
    ).rejects.toBeInstanceOf(DatabaseError)
    expect(await db.query('SELECT COUNT(*) AS c FROM t')).toEqual([{ c: 0 }])
  })

  it('rejects nested transactions with a clear error and keeps the outer one usable', async () => {
    const db = await fresh()
    await db.transaction(async (tx) => {
      await tx.run('INSERT INTO t (name) VALUES (?)', ['outer'])
      await expect(db.transaction(async () => undefined)).rejects.toThrow(/already active/)
      await tx.run('INSERT INTO t (name) VALUES (?)', ['still outer'])
    })
    expect(await db.query('SELECT COUNT(*) AS c FROM t')).toEqual([{ c: 2 }])
  })

  it('wraps SQL errors in DatabaseError with the statement snippet', async () => {
    const db = await fresh()
    await expect(db.query('SELEC nonsense')).rejects.toMatchObject({ name: 'DatabaseError', code: 'database' })
    await expect(db.run('INSERT INTO missing VALUES (1)')).rejects.toThrow(/\[sql: INSERT INTO missing/)
  })

  it('reads and writes PRAGMA user_version and validates the value', async () => {
    const db = await fresh()
    expect(await db.getUserVersion()).toBe(0)
    await db.setUserVersion(7)
    expect(await db.getUserVersion()).toBe(7)
    await expect(db.setUserVersion(-1)).rejects.toBeInstanceOf(DatabaseError)
    await expect(db.setUserVersion(1.5)).rejects.toBeInstanceOf(DatabaseError)
  })

  it('exports an image that reopens with the same data, and keeps foreign keys enabled', async () => {
    const db = await fresh()
    await db.exec('PRAGMA foreign_keys = ON')
    await db.run('INSERT INTO t (name) VALUES (?)', ['persisted'])
    const image = db.export()
    expect(image.byteLength).toBeGreaterThan(0)
    expect(await db.query('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }])
    const copy = await createSqlJsDatabase({ wasmBinary: wasm, data: image })
    open.push(copy)
    expect(await copy.query('SELECT name FROM t')).toEqual([{ name: 'persisted' }])
  })

  it('refuses to export inside a transaction', async () => {
    const db = await fresh()
    await db.transaction(async () => {
      expect(() => db.export()).toThrow(/transaction/)
    })
  })

  it('throws after close()', async () => {
    const db = await fresh()
    await db.close()
    await db.close() // idempotent
    await expect(db.query('SELECT 1')).rejects.toThrow(/closed/)
  })

  it('persists through the persist hook after writes (debounced) and on close', async () => {
    const saved: Uint8Array[] = []
    const db = await createSqlJsDatabase({ wasmBinary: wasm, persist: { save: async (img) => { saved.push(img) }, debounceMs: 5 } })
    open.push(db)
    await db.exec('CREATE TABLE p (x)')
    await db.run('INSERT INTO p VALUES (1)')
    await db.run('INSERT INTO p VALUES (2)')
    await new Promise((r) => setTimeout(r, 40))
    expect(saved.length).toBe(1)
    await db.run('INSERT INTO p VALUES (3)')
    await db.close()
    expect(saved.length).toBe(2)
    const reopened = await createSqlJsDatabase({ wasmBinary: wasm, data: saved[1] })
    open.push(reopened)
    expect(await reopened.query('SELECT COUNT(*) AS c FROM p')).toEqual([{ c: 3 }])
  })
})
