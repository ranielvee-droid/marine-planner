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

export async function loadSqlJsImage(name: string): Promise<Uint8Array | null> {
  if (!hasIndexedDb()) return null
  const db = await openStore()
  try {
    const value: unknown = await awaitRequest(db.transaction(STORE, 'readonly').objectStore(STORE).get(name))
    if (value instanceof Uint8Array) return value
    if (value instanceof ArrayBuffer) return new Uint8Array(value)
    return null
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
