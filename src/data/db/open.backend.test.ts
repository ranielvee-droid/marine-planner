import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { openDatabase, shouldUseCapacitor } from './open'
import { loadNodeWasmBinary, loadSqlJs } from './sqljs'
import { deleteSqlJsImage } from './sqljsIdb'

// Separate file: a defined custom element cannot be removed again, so it must not leak into
// the other openDatabase tests.
beforeAll(async () => {
  await loadSqlJs({ wasmBinary: await loadNodeWasmBinary() })
  customElements.define('jeep-sqlite', class extends HTMLElement {})
})

afterEach(async () => {
  await deleteSqlJsImage('seafarer')
})

describe("openDatabase({ backend: 'sqljs' })", () => {
  it('uses the sql.js fallback even when jeep-sqlite is defined (initPlatform failed)', async () => {
    expect(shouldUseCapacitor()).toBe(true)
    const db = await openDatabase({ backend: 'sqljs' })
    try {
      expect(db.kind).toBe('sqljs')
    } finally {
      await db.close()
    }
  })
})
