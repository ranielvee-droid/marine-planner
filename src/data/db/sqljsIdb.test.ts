import { describe, expect, it } from 'vitest'
import { deleteSqlJsImage, hasIndexedDb, loadSqlJsImage, saveSqlJsImage } from './sqljsIdb'

describe('sqljs IndexedDB image store', () => {
  it('stores, reloads and deletes an image by name', async () => {
    expect(hasIndexedDb()).toBe(true)
    expect(await loadSqlJsImage('idb-test')).toBeNull()
    await saveSqlJsImage('idb-test', new Uint8Array([1, 2, 3]))
    const loaded = await loadSqlJsImage('idb-test')
    expect(Array.from(loaded ?? [])).toEqual([1, 2, 3])
    await saveSqlJsImage('idb-test', new Uint8Array([9]))
    expect(Array.from((await loadSqlJsImage('idb-test')) ?? [])).toEqual([9])
    await deleteSqlJsImage('idb-test')
    expect(await loadSqlJsImage('idb-test')).toBeNull()
  })
})
