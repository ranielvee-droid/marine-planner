/**
 * Attachment file store: the bytes of scans and photos, keyed by `attachment.id`
 * (docs/architecture.md §4.4: ids match `[A-Za-z0-9_-]{1,64}`, so they are safe file names).
 *
 * - Android: `@capacitor/filesystem`, `Directory.Data` (app-private), `attachments/<id>`.
 * - Web: IndexedDB database `seafarer-attachments`, object store `files`.
 * - Memory: tests and previews.
 *
 * The store knows nothing about the database; `./service.ts` keeps rows and files in step.
 */
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { SAFE_ID_PATTERN } from '@/data/repositories/attachments'
import { type Bytes, ensureDir, readResultToBytes, toBase64, toBytes } from '@/data/platform/files'
import { AttachmentError } from './errors'

export interface AttachmentFileStore {
  readonly kind: 'android' | 'web' | 'memory'
  /** Writes (or replaces) the file for `id`. */
  write(id: string, bytes: Uint8Array): Promise<void>
  /** The file's bytes, or null when there is no file for `id`. */
  read(id: string): Promise<Bytes | null>
  /** Deletes the file; succeeds when there is none. */
  remove(id: string): Promise<void>
  /** Ids of every stored file (for orphan cleanup). */
  list(): Promise<string[]>
}

export function assertAttachmentId(id: string): string {
  if (typeof id !== 'string' || !SAFE_ID_PATTERN.test(id)) throw new AttachmentError('invalid_id', `Unsafe attachment id "${String(id)}"`)
  return id
}

function storageError(action: string, id: string, err: unknown): AttachmentError {
  const message = err instanceof Error ? err.message : String(err)
  return new AttachmentError('storage', `Could not ${action} attachment ${id}: ${message}`, { id }, err)
}

// ---------------------------------------------------------------------------------------------
// Android

export const ANDROID_ATTACHMENT_DIR = 'attachments'

export type AttachmentFilesystemApi = Pick<typeof Filesystem, 'writeFile' | 'readFile' | 'deleteFile' | 'readdir' | 'mkdir'>

function isMissingFile(err: unknown): boolean {
  return /not exist|does not exist|no such file|not found|ENOENT/i.test(err instanceof Error ? err.message : String(err))
}

export class AndroidAttachmentStore implements AttachmentFileStore {
  readonly kind = 'android' as const

  constructor(
    private readonly fs: AttachmentFilesystemApi = Filesystem,
    private readonly directory: Directory = Directory.Data,
    private readonly dir: string = ANDROID_ATTACHMENT_DIR,
  ) {}

  private path(id: string): string {
    return `${this.dir}/${assertAttachmentId(id)}`
  }

  async write(id: string, bytes: Uint8Array): Promise<void> {
    const path = this.path(id)
    try {
      await ensureDir(this.dir, this.directory, this.fs)
      // No encoding: the plugin treats the string as base64 and writes binary data.
      await this.fs.writeFile({ path, directory: this.directory, data: toBase64(bytes), recursive: true })
    } catch (err) {
      throw storageError('save', id, err)
    }
  }

  async read(id: string): Promise<Bytes | null> {
    const path = this.path(id)
    try {
      const result = await this.fs.readFile({ path, directory: this.directory })
      return await readResultToBytes(result.data)
    } catch (err) {
      if (isMissingFile(err)) return null
      throw storageError('read', id, err)
    }
  }

  async remove(id: string): Promise<void> {
    const path = this.path(id)
    try {
      await this.fs.deleteFile({ path, directory: this.directory })
    } catch (err) {
      if (isMissingFile(err)) return
      throw storageError('delete', id, err)
    }
  }

  async list(): Promise<string[]> {
    try {
      const { files } = await this.fs.readdir({ path: this.dir, directory: this.directory })
      return files.filter((f) => f.type === 'file' && SAFE_ID_PATTERN.test(f.name)).map((f) => f.name)
    } catch {
      return [] // The folder does not exist yet.
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Web (IndexedDB)

export const WEB_ATTACHMENT_DB = 'seafarer-attachments'
export const WEB_ATTACHMENT_STORE = 'files'

interface WebRecord {
  id: string
  bytes: ArrayBuffer
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export class WebAttachmentStore implements AttachmentFileStore {
  readonly kind = 'web' as const
  private dbPromise: Promise<IDBDatabase> | null = null

  constructor(
    private readonly idb: IDBFactory | undefined = globalThis.indexedDB,
    private readonly dbName: string = WEB_ATTACHMENT_DB,
  ) {}

  private open(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        if (!this.idb) {
          reject(new AttachmentError('storage', 'IndexedDB is not available'))
          return
        }
        const request = this.idb.open(this.dbName, 1)
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(WEB_ATTACHMENT_STORE)) request.result.createObjectStore(WEB_ATTACHMENT_STORE, { keyPath: 'id' })
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'))
      })
      this.dbPromise.catch(() => {
        this.dbPromise = null
      })
    }
    return this.dbPromise
  }

  private async withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open()
    const tx = db.transaction(WEB_ATTACHMENT_STORE, mode)
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
    })
    const result = await promisify(fn(tx.objectStore(WEB_ATTACHMENT_STORE)))
    await done
    return result
  }

  async write(id: string, bytes: Uint8Array): Promise<void> {
    assertAttachmentId(id)
    const record: WebRecord = { id, bytes: toBytes(bytes).buffer }
    try {
      await this.withStore('readwrite', (store) => store.put(record))
    } catch (err) {
      throw storageError('save', id, err)
    }
  }

  async read(id: string): Promise<Bytes | null> {
    assertAttachmentId(id)
    try {
      const record = (await this.withStore('readonly', (store) => store.get(id))) as WebRecord | undefined
      return record ? new Uint8Array(record.bytes.slice(0)) : null
    } catch (err) {
      throw storageError('read', id, err)
    }
  }

  async remove(id: string): Promise<void> {
    assertAttachmentId(id)
    try {
      await this.withStore('readwrite', (store) => store.delete(id))
    } catch (err) {
      throw storageError('delete', id, err)
    }
  }

  async list(): Promise<string[]> {
    const keys = await this.withStore('readonly', (store) => store.getAllKeys())
    return keys.filter((k): k is string => typeof k === 'string')
  }

  /** Closes the IndexedDB connection (tests). */
  async close(): Promise<void> {
    const db = await this.dbPromise?.catch(() => null)
    db?.close()
    this.dbPromise = null
  }
}

// ---------------------------------------------------------------------------------------------
// Memory

export class MemoryAttachmentStore implements AttachmentFileStore {
  readonly kind = 'memory' as const
  readonly files = new Map<string, Bytes>()

  async write(id: string, bytes: Uint8Array): Promise<void> {
    this.files.set(assertAttachmentId(id), toBytes(bytes))
  }

  async read(id: string): Promise<Bytes | null> {
    const bytes = this.files.get(assertAttachmentId(id))
    return bytes ? toBytes(bytes) : null
  }

  async remove(id: string): Promise<void> {
    this.files.delete(assertAttachmentId(id))
  }

  async list(): Promise<string[]> {
    return [...this.files.keys()]
  }
}

// ---------------------------------------------------------------------------------------------

export function createAttachmentStore(): AttachmentFileStore {
  return Capacitor.isNativePlatform() ? new AndroidAttachmentStore() : new WebAttachmentStore()
}

let defaultStore: AttachmentFileStore | null = null

/** The app's store (one per page). Tests can swap it with `setDefaultAttachmentStore`. */
export function getDefaultAttachmentStore(): AttachmentFileStore {
  defaultStore ??= createAttachmentStore()
  return defaultStore
}

/** Replaces the default store (tests, previews); `null` resets to the platform store. */
export function setDefaultAttachmentStore(store: AttachmentFileStore | null): void {
  defaultStore = store
}
