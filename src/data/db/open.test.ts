import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { LATEST_SCHEMA_VERSION } from './migrations'
import { defaultWasmLocateFile, openDatabase, openTestDatabase, shouldUseCapacitor } from './open'
import { deleteSqlJsImage } from './sqljsIdb'
import { loadNodeWasmBinary, loadSqlJs } from './sqljs'
import type { Database } from './Database'

const open: Database[] = []

// sql.js is initialised once per process and the first caller's options win. Load it from the
// node_modules wasm up front so the tests do not depend on their order (the browser fallback
// would otherwise try to read /assets/sql-wasm.wasm from disk).
beforeAll(async () => {
  await loadSqlJs({ wasmBinary: await loadNodeWasmBinary() })
})

afterEach(async () => {
  for (const db of open.splice(0)) await db.close().catch(() => undefined)
  await deleteSqlJsImage('seafarer')
})

describe('openTestDatabase', () => {
  it('returns a migrated in-memory database with foreign keys on', async () => {
    const db = await openTestDatabase()
    open.push(db)
    expect(db.kind).toBe('sqljs')
    expect(await db.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
    expect(await db.query('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }])
  })
})

describe('openDatabase (browser fallback)', () => {
  it('locates the bundled wasm under /assets', () => {
    expect(defaultWasmLocateFile('sql-wasm.wasm')).toBe('/assets/sql-wasm.wasm')
    expect(defaultWasmLocateFile('sql-wasm-browser.wasm')).toBe('/assets/sql-wasm.wasm')
  })

  it('uses sql.js when neither native nor jeep-sqlite is available and persists the image to IndexedDB', async () => {
    expect(shouldUseCapacitor()).toBe(false)
    // sql.js was initialised with the wasm bytes in beforeAll (one wasm per process).
    const first = await openDatabase()
    expect(first.kind).toBe('sqljs')
    await first.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Persisted', '', 't', 't')")
    await first.close() // flushes the image
    const second = await openDatabase()
    open.push(second)
    expect(await second.query('SELECT full_name FROM person')).toEqual([{ full_name: 'Persisted' }])
    expect(await second.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
  })
})

describe('openDatabase (adversarial)', () => {
  it('keeps an unreadable stored image aside and starts with an empty, migrated database', async () => {
    const { saveSqlJsImage, loadSqlJsImage } = await import('./sqljsIdb')
    const garbage = new TextEncoder().encode('this is not a SQLite file at all, just text'.repeat(200))
    await saveSqlJsImage('seafarer', garbage)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const db = await openDatabase()
      open.push(db)
      expect(db.kind).toBe('sqljs')
      expect(await db.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
      expect(await db.query('SELECT COUNT(*) AS n FROM person')).toEqual([{ n: 0 }])
      expect(errorSpy).toHaveBeenCalled()
    } finally {
      errorSpy.mockRestore()
    }
    const asideKeys = await listImageKeys()
    const aside = asideKeys.find((k) => k.startsWith('seafarer.unreadable-'))
    expect(aside).toBeDefined()
    expect(Array.from((await loadSqlJsImage(aside ?? '')) ?? [])).toEqual(Array.from(garbage))
    for (const k of asideKeys) await deleteSqlJsImage(k)
  })

  it('refuses (does not wipe) a stored database from a newer app version', async () => {
    const first = await openDatabase()
    await first.setUserVersion(LATEST_SCHEMA_VERSION + 5)
    await first.close()
    await expect(openDatabase()).rejects.toMatchObject({ code: 'unsupported' })
    const { loadSqlJsImage } = await import('./sqljsIdb')
    expect(await loadSqlJsImage('seafarer')).not.toBeNull()
  })

  it('chooses Capacitor on a native platform even without the jeep-sqlite element', async () => {
    const { Capacitor } = await import('@capacitor/core')
    const spy = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
    try {
      expect(shouldUseCapacitor()).toBe(true)
    } finally {
      spy.mockRestore()
    }
  })
})

// Last: custom elements cannot be undefined again, so this changes the choice for later tests.
describe('openDatabase (jeep-sqlite present)', () => {
  it('prefers the Capacitor implementation once the jeep-sqlite element is defined', () => {
    customElements.define('jeep-sqlite', class extends HTMLElement {})
    expect(shouldUseCapacitor()).toBe(true)
  })
})

/** Keys in the fallback's IndexedDB store (test helper). */
function listImageKeys(): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('seafarer-sqljs', 1)
    req.onsuccess = () => {
      const idb = req.result
      const keysReq = idb.transaction('images', 'readonly').objectStore('images').getAllKeys()
      keysReq.onsuccess = () => {
        idb.close()
        resolve(keysReq.result.map(String))
      }
      keysReq.onerror = () => reject(keysReq.error)
    }
    req.onerror = () => reject(req.error)
  })
}
