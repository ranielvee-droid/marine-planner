import { afterEach, describe, expect, it } from 'vitest'
import { LATEST_SCHEMA_VERSION } from './migrations'
import { defaultWasmLocateFile, openDatabase, openTestDatabase, shouldUseCapacitor } from './open'
import { deleteSqlJsImage } from './sqljsIdb'
import type { Database } from './Database'

const open: Database[] = []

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
    // The module was already initialised with the wasm bytes by openTestDatabase above (one wasm per process).
    const first = await openDatabase()
    expect(first.kind).toBe('sqljs')
    await first.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', 'Persisted', '', 't', 't')")
    await first.close() // flushes the image
    const second = await openDatabase()
    open.push(second)
    expect(await second.query('SELECT full_name FROM person')).toEqual([{ full_name: 'Persisted' }])
    expect(await second.getUserVersion()).toBe(LATEST_SCHEMA_VERSION)
  })

  it('prefers the Capacitor implementation once the jeep-sqlite element is defined', () => {
    customElements.define('jeep-sqlite', class extends HTMLElement {})
    expect(shouldUseCapacitor()).toBe(true)
  })
})
