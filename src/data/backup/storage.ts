/**
 * Where backup files live (docs/architecture.md §8).
 * Android: `Documents/SeafarerAssistant/Backups/` (visible in the Files app for copying to USB-C).
 * Web: IndexedDB database `seafarer-backups`, store `files`, plus an optional Blob download.
 */
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { type Bytes, ensureDir, readResultToBytes, toBase64, toBytes } from '@/data/platform/files'
import { BackupError, MIME_TYPE, assertSafeFileName, compareBackupNamesNewestFirst, isBackupFileName, parseBackupFileDate } from './format'

export interface SavedBackup {
  fileName: string
  sizeBytes: number
  /** From the file name when it follows the backup pattern, else the file's modification time. */
  createdAt: string
  /** Native file uri (Android only). */
  uri?: string
}

export interface BackupStore {
  readonly kind: 'android' | 'web' | 'memory'
  save(fileName: string, bytes: Uint8Array): Promise<SavedBackup>
  /** Backup files (names matching the backup pattern), newest first. */
  list(): Promise<SavedBackup[]>
  read(fileName: string): Promise<Bytes>
  remove(fileName: string): Promise<void>
  /** Deletes all but the newest `keep` backups; returns the removed names. */
  prune(keep: number): Promise<string[]>
}

function sortNewestFirst(items: SavedBackup[]): SavedBackup[] {
  return items.sort((a, b) => compareBackupNamesNewestFirst(a.fileName, b.fileName))
}

async function pruneStore(store: Pick<BackupStore, 'list' | 'remove'>, keep: number): Promise<string[]> {
  const n = Math.max(0, Math.trunc(Number.isFinite(keep) ? keep : 0))
  const all = await store.list()
  const removed: string[] = []
  for (const item of all.slice(n)) {
    await store.remove(item.fileName)
    removed.push(item.fileName)
  }
  return removed
}

function storageError(action: string, fileName: string, err: unknown): BackupError {
  const message = err instanceof Error ? err.message : String(err)
  return new BackupError('storage', `Could not ${action} ${fileName}: ${message}`, { fileName }, err)
}

// ---------------------------------------------------------------------------------------------
// Android (and any native platform)

export const ANDROID_BACKUP_DIR = 'SeafarerAssistant/Backups'

/** The @capacitor/filesystem methods this store uses (injectable for tests). */
export type FilesystemApi = Pick<typeof Filesystem, 'writeFile' | 'readFile' | 'deleteFile' | 'readdir' | 'mkdir'>

export class AndroidBackupStore implements BackupStore {
  readonly kind = 'android' as const

  constructor(
    private readonly fs: FilesystemApi = Filesystem,
    private readonly directory: Directory = Directory.Documents,
    private readonly dir: string = ANDROID_BACKUP_DIR,
  ) {}

  private path(fileName: string): string {
    return `${this.dir}/${assertSafeFileName(fileName)}`
  }

  async save(fileName: string, bytes: Uint8Array): Promise<SavedBackup> {
    const path = this.path(fileName)
    try {
      await ensureDir(this.dir, this.directory, this.fs)
      // No encoding: the plugin treats the string as base64 and writes binary data.
      const result = await this.fs.writeFile({ path, directory: this.directory, data: toBase64(bytes), recursive: true })
      return { fileName, sizeBytes: bytes.length, createdAt: parseBackupFileDate(fileName) ?? new Date().toISOString(), uri: result.uri }
    } catch (err) {
      throw storageError('save', fileName, err)
    }
  }

  async list(): Promise<SavedBackup[]> {
    let files
    try {
      files = (await this.fs.readdir({ path: this.dir, directory: this.directory })).files
    } catch {
      return [] // The folder does not exist yet.
    }
    return sortNewestFirst(
      files
        .filter((f) => f.type === 'file' && isBackupFileName(f.name))
        .map((f) => ({
          fileName: f.name,
          sizeBytes: f.size,
          createdAt: parseBackupFileDate(f.name) ?? new Date(f.mtime).toISOString(),
          uri: f.uri,
        })),
    )
  }

  async read(fileName: string): Promise<Bytes> {
    const path = this.path(fileName)
    try {
      const result = await this.fs.readFile({ path, directory: this.directory })
      return await readResultToBytes(result.data)
    } catch (err) {
      throw storageError('read', fileName, err)
    }
  }

  async remove(fileName: string): Promise<void> {
    const path = this.path(fileName)
    try {
      await this.fs.deleteFile({ path, directory: this.directory })
    } catch (err) {
      throw storageError('delete', fileName, err)
    }
  }

  prune(keep: number): Promise<string[]> {
    return pruneStore(this, keep)
  }
}

// ---------------------------------------------------------------------------------------------
// Web (IndexedDB)

export const WEB_DB_NAME = 'seafarer-backups'
export const WEB_STORE = 'files'

interface WebRecord {
  fileName: string
  bytes: ArrayBuffer
  sizeBytes: number
  savedAt: string
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export class WebBackupStore implements BackupStore {
  readonly kind = 'web' as const
  private dbPromise: Promise<IDBDatabase> | null = null

  constructor(
    private readonly idb: IDBFactory = globalThis.indexedDB,
    private readonly dbName: string = WEB_DB_NAME,
  ) {}

  private open(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        if (!this.idb) {
          reject(new BackupError('storage', 'IndexedDB is not available'))
          return
        }
        const request = this.idb.open(this.dbName, 1)
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(WEB_STORE)) request.result.createObjectStore(WEB_STORE, { keyPath: 'fileName' })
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
    const tx = db.transaction(WEB_STORE, mode)
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
    })
    const result = await promisify(fn(tx.objectStore(WEB_STORE)))
    await done
    return result
  }

  async save(fileName: string, bytes: Uint8Array): Promise<SavedBackup> {
    assertSafeFileName(fileName)
    const savedAt = new Date().toISOString()
    const record: WebRecord = { fileName, bytes: toBytes(bytes).buffer, sizeBytes: bytes.length, savedAt }
    try {
      await this.withStore('readwrite', (store) => store.put(record))
    } catch (err) {
      throw storageError('save', fileName, err)
    }
    return { fileName, sizeBytes: bytes.length, createdAt: parseBackupFileDate(fileName) ?? savedAt }
  }

  async list(): Promise<SavedBackup[]> {
    const records = (await this.withStore('readonly', (store) => store.getAll())) as WebRecord[]
    return sortNewestFirst(
      records
        .filter((r) => isBackupFileName(r.fileName))
        .map((r) => ({ fileName: r.fileName, sizeBytes: r.sizeBytes, createdAt: parseBackupFileDate(r.fileName) ?? r.savedAt })),
    )
  }

  async read(fileName: string): Promise<Bytes> {
    assertSafeFileName(fileName)
    const record = (await this.withStore('readonly', (store) => store.get(fileName))) as WebRecord | undefined
    if (!record) throw new BackupError('storage', `Backup ${fileName} not found`, { fileName })
    return new Uint8Array(record.bytes.slice(0))
  }

  async remove(fileName: string): Promise<void> {
    assertSafeFileName(fileName)
    await this.withStore('readwrite', (store) => store.delete(fileName))
  }

  prune(keep: number): Promise<string[]> {
    return pruneStore(this, keep)
  }

  /** Closes the IndexedDB connection (tests). */
  async close(): Promise<void> {
    const db = await this.dbPromise?.catch(() => null)
    db?.close()
    this.dbPromise = null
  }
}

// ---------------------------------------------------------------------------------------------
// In-memory (tests and previews)

export class MemoryBackupStore implements BackupStore {
  readonly kind = 'memory' as const
  readonly files = new Map<string, Bytes>()

  async save(fileName: string, bytes: Uint8Array): Promise<SavedBackup> {
    assertSafeFileName(fileName)
    this.files.set(fileName, toBytes(bytes))
    return { fileName, sizeBytes: bytes.length, createdAt: parseBackupFileDate(fileName) ?? new Date().toISOString() }
  }

  async list(): Promise<SavedBackup[]> {
    return sortNewestFirst(
      [...this.files.entries()]
        .filter(([name]) => isBackupFileName(name))
        .map(([fileName, bytes]) => ({ fileName, sizeBytes: bytes.length, createdAt: parseBackupFileDate(fileName) ?? '' })),
    )
  }

  async read(fileName: string): Promise<Bytes> {
    const bytes = this.files.get(fileName)
    if (!bytes) throw new BackupError('storage', `Backup ${fileName} not found`, { fileName })
    return toBytes(bytes)
  }

  async remove(fileName: string): Promise<void> {
    this.files.delete(fileName)
  }

  prune(keep: number): Promise<string[]> {
    return pruneStore(this, keep)
  }
}

// ---------------------------------------------------------------------------------------------

export function createBackupStore(): BackupStore {
  return Capacitor.isNativePlatform() ? new AndroidBackupStore() : new WebBackupStore()
}

/** Web only: offers the file as a download through a Blob object URL. Returns false on native. */
export function downloadBackup(fileName: string, bytes: Uint8Array, doc: Document = document): boolean {
  if (Capacitor.isNativePlatform()) return false
  assertSafeFileName(fileName)
  const url = URL.createObjectURL(new Blob([toBytes(bytes)], { type: MIME_TYPE }))
  try {
    const a = doc.createElement('a')
    a.href = url
    a.download = fileName
    a.rel = 'noopener'
    a.style.display = 'none'
    doc.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    // Give the browser a moment to start the download before the URL is revoked.
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return true
}

export interface ShareOptions {
  title?: string
  dialogTitle?: string
}

/**
 * Native only: writes the file to the cache directory and opens the Android share sheet.
 * Returns false on web (use `downloadBackup` there).
 */
export async function shareBackup(
  fileName: string,
  bytes: Uint8Array,
  options: ShareOptions = {},
  deps: { fs?: Pick<typeof Filesystem, 'writeFile'>; share?: Pick<typeof Share, 'share'>; isNative?: () => boolean } = {},
): Promise<boolean> {
  const native = deps.isNative?.() ?? Capacitor.isNativePlatform()
  if (!native) return false
  assertSafeFileName(fileName)
  const fs = deps.fs ?? Filesystem
  const share = deps.share ?? Share
  const written = await fs.writeFile({ path: fileName, directory: Directory.Cache, data: toBase64(bytes) })
  try {
    await share.share({ title: options.title, dialogTitle: options.dialogTitle, files: [written.uri] })
  } catch (err) {
    // Closing the share sheet rejects with "Share canceled"; that is not an error.
    if (/cancel/i.test(err instanceof Error ? err.message : String(err))) return false
    throw err
  }
  return true
}
