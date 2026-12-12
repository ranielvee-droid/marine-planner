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

  it('fails a nested transaction (through db instead of tx) with a clear error after the lock timeout', async () => {
    const db = await createSqlJsDatabase({ wasmBinary: wasm, lockTimeoutMs: 30 })
    open.push(db)
    await db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)')
    await db.transaction(async (tx) => {
      await tx.run('INSERT INTO t (name) VALUES (?)', ['outer'])
      await expect(db.transaction(async () => undefined)).rejects.toThrow(/use the tx argument/)
      await expect(db.query('SELECT 1')).rejects.toBeInstanceOf(DatabaseError)
      await tx.run('INSERT INTO t (name) VALUES (?)', ['still outer'])
    })
    expect(await db.query('SELECT COUNT(*) AS c FROM t')).toEqual([{ c: 2 }])
  })

  it('serialises two concurrent transactions instead of rejecting the second', async () => {
    const db = await fresh()
    let releaseFirst!: () => void
    const gate = new Promise<void>((r) => {
      releaseFirst = r
    })
    const order: string[] = []
    const first = db.transaction(async (tx) => {
      order.push('first:start')
      await tx.run('INSERT INTO t (name) VALUES (?)', ['a'])
      await gate
      order.push('first:end')
    })
    const second = db.transaction(async (tx) => {
      order.push('second:start')
      await tx.run('INSERT INTO t (name) VALUES (?)', ['b'])
    })
    await new Promise((r) => setTimeout(r, 10))
    expect(order).toEqual(['first:start'])
    releaseFirst()
    await Promise.all([first, second])
    expect(order).toEqual(['first:start', 'first:end', 'second:start'])
    expect(await db.query('SELECT name FROM t ORDER BY id')).toEqual([{ name: 'a' }, { name: 'b' }])
  })

  it('does not let a concurrent write join (and be rolled back with) another caller\'s transaction', async () => {
    const db = await fresh()
    let releaseTx!: () => void
    const gate = new Promise<void>((r) => {
      releaseTx = r
    })
    const failing = db.transaction(async (tx) => {
      await tx.run('INSERT INTO t (name) VALUES (?)', ['rolled back'])
      await gate
      throw new Error('abort')
    })
    const independent = db.run('INSERT INTO t (name) VALUES (?)', ['independent'])
    await new Promise((r) => setTimeout(r, 10))
    releaseTx()
    await expect(failing).rejects.toThrow('abort')
    await independent
    expect(await db.query('SELECT name FROM t')).toEqual([{ name: 'independent' }])
  })

  it('keeps working after a rejected transaction when many writes race', async () => {
    const db = await fresh()
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        i % 5 === 0
          ? db.transaction(async (tx) => {
              await tx.run('INSERT INTO t (name) VALUES (?)', [`bad${i}`])
              throw new Error(`fail ${i}`)
            })
          : db.transaction(async (tx) => {
              await tx.run('INSERT INTO t (name, n) VALUES (?, ?)', [`ok${i}`, i])
            }),
      ),
    )
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(4)
    expect(await db.query('SELECT COUNT(*) AS c FROM t')).toEqual([{ c: 16 }])
    expect(await db.query("SELECT COUNT(*) AS c FROM t WHERE name LIKE 'bad%'")).toEqual([{ c: 0 }])
    expect(db.inTransaction).toBe(false)
  })

  it('wraps a failing COMMIT (deferred foreign key) in DatabaseError and rolls back', async () => {
    const db = await fresh()
    await db.exec('PRAGMA foreign_keys = ON')
    await db.exec('CREATE TABLE parent (id TEXT PRIMARY KEY); CREATE TABLE child (id TEXT, pid TEXT REFERENCES parent(id) DEFERRABLE INITIALLY DEFERRED)')
    await expect(
      db.transaction(async (tx) => {
        await tx.run('INSERT INTO child (id, pid) VALUES (?, ?)', ['c', 'missing'])
      }),
    ).rejects.toMatchObject({ name: 'DatabaseError', message: expect.stringContaining('COMMIT') })
    expect(await db.query('SELECT COUNT(*) AS c FROM child')).toEqual([{ c: 0 }])
    await db.run('INSERT INTO parent (id) VALUES (?)', ['p'])
  })

  it('close() waits for a running transaction to finish', async () => {
    const db = await fresh()
    let release!: () => void
    const gate = new Promise<void>((r) => {
      release = r
    })
    const tx = db.transaction(async (t) => {
      await gate
      await t.run('INSERT INTO t (name) VALUES (?)', ['late'])
      return 'done'
    })
    const closing = db.close()
    release()
    await expect(tx).resolves.toBe('done')
    await closing
    await expect(db.run('INSERT INTO t (name) VALUES (?)', ['x'])).rejects.toThrow(/closed/)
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

  it('round-trips a large (2 MB) blob and an empty one', async () => {
    const db = await fresh()
    const big = new Uint8Array(2 * 1024 * 1024)
    for (let i = 0; i < big.length; i += 4096) big[i] = i % 251
    await db.run('INSERT INTO t (name, blob) VALUES (?, ?)', ['big', big])
    await db.run('INSERT INTO t (name, blob) VALUES (?, ?)', ['empty', new Uint8Array(0)])
    const rows = await db.query<{ name: string; len: number }>('SELECT name, length(blob) AS len FROM t ORDER BY id')
    expect(rows).toEqual([
      { name: 'big', len: big.length },
      { name: 'empty', len: 0 },
    ])
    const [row] = await db.query<{ blob: Uint8Array }>('SELECT blob FROM t WHERE name = ?', ['big'])
    expect(row?.blob[4096]).toBe(4096 % 251)
  })

  it('treats SQL text in parameters as data (no injection)', async () => {
    const db = await fresh()
    const evil = "x'); DROP TABLE t; --"
    await db.run('INSERT INTO t (name) VALUES (?)', [evil])
    expect(await db.query('SELECT name FROM t WHERE name = ?', [evil])).toEqual([{ name: evil }])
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
