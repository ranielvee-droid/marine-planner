/**
 * IndexedDB store for the sql.js fallback's database image, so a browser session without the
 * jeep-sqlite element still keeps its data across reloads. One record per database name.
 */

const IDB_NAME = 'seafarer-sqljs'
const STORE = 'images'

export function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null
}

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('indexedDB.open failed'))
    request.onblocked = () => reject(new Error('indexedDB.open blocked'))
  })
}

function awaitRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

function awaitTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

/**
 * Structured clone may hand back typed arrays from another realm (e.g. fake-indexeddb under
 * jsdom), so `instanceof` is not reliable here; check the tag instead.
 */
function toBytes(value: unknown): Uint8Array | null {
  const tag = Object.prototype.toString.call(value)
  if (tag === '[object Uint8Array]') {
    if (value instanceof Uint8Array) return value
    const v = value as ArrayBufferView
    return new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice()
  }
  if (tag === '[object ArrayBuffer]') return new Uint8Array(value as ArrayBuffer).slice()
  return null
}

export async function loadSqlJsImage(name: string): Promise<Uint8Array | null> {
  if (!hasIndexedDb()) return null
  const db = await openStore()
  try {
    const value: unknown = await awaitRequest(db.transaction(STORE, 'readonly').objectStore(STORE).get(name))
    return toBytes(value)
  } finally {
    db.close()
  }
}

export async function saveSqlJsImage(name: string, image: Uint8Array): Promise<void> {
  if (!hasIndexedDb()) return
  const db = await openStore()
  try {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(image, name)
    await awaitTransaction(tx)
  } finally {
    db.close()
  }
}

export async function deleteSqlJsImage(name: string): Promise<void> {
  if (!hasIndexedDb()) return
  const db = await openStore()
  try {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(name)
    await awaitTransaction(tx)
  } finally {
    db.close()
  }
}
