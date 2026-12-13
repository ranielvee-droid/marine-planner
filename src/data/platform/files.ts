/**
 * Thin, binary-safe file helpers shared by backup/restore (docs/architecture.md §8).
 * Native file access goes through @capacitor/filesystem; nothing here touches the network.
 */
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'

/** Bytes backed by a plain ArrayBuffer (what WebCrypto and Blob accept in TS 5.9 lib types). */
export type Bytes = Uint8Array<ArrayBuffer>

/** Copies when needed so the result is backed by a plain, exactly-sized ArrayBuffer. */
export function toBytes(data: Uint8Array | ArrayBuffer): Bytes {
  // ArrayBuffer.isView instead of instanceof: test environments mix realms (jsdom vs Node).
  if (!ArrayBuffer.isView(data)) return new Uint8Array(data)
  const copy = new Uint8Array(data.byteLength)
  copy.set(data)
  return copy
}

const CHUNK = 0x8000

/** Base64 for any bytes. Chunked so large files do not overflow the call stack. */
export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

/** Decodes standard or URL-safe base64 (whitespace and a data: URL prefix are tolerated). */
export function fromBase64(text: string): Bytes {
  let clean = text.trim()
  const comma = clean.startsWith('data:') ? clean.indexOf(',') : -1
  if (comma >= 0) clean = clean.slice(comma + 1)
  clean = clean.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  const pad = clean.length % 4
  if (pad === 1) throw new RangeError('fromBase64: invalid length')
  if (pad > 0) clean += '='.repeat(4 - pad)
  let binary: string
  try {
    binary = atob(clean)
  } catch {
    throw new RangeError('fromBase64: invalid characters')
  }
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i)
  return out
}

/** Subset of the file picker's `PickedFile` this module reads. */
export interface PickedFileLike {
  name?: string
  data?: string
  blob?: Blob
  path?: string
}

async function blobBytes(blob: Blob): Promise<Bytes> {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer())
  // Older WebViews / jsdom: fall back to FileReader.
  return new Promise<Bytes>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'))
    reader.readAsArrayBuffer(blob)
  })
}

/** Converts what `Filesystem.readFile` returns without an encoding (base64 or a Blob on web). */
export async function readResultToBytes(data: string | Blob): Promise<Bytes> {
  return typeof data === 'string' ? fromBase64(data) : blobBytes(data)
}

/**
 * Reads a whole file as bytes: an absolute path or `file://`/`content://` uri, or a file picked
 * with @capawesome/capacitor-file-picker (inline base64 `data`, a web `blob`, or a native `path`).
 */
export async function readFileBytes(source: string | PickedFileLike, directory?: Directory): Promise<Bytes> {
  if (typeof source === 'string') {
    const result = await Filesystem.readFile(directory ? { path: source, directory } : { path: source })
    return readResultToBytes(result.data)
  }
  if (typeof source.data === 'string') return fromBase64(source.data)
  if (source.blob) return blobBytes(source.blob)
  if (source.path) return readFileBytes(source.path)
  throw new Error('readFileBytes: the picked file has no data, blob or path')
}

/** Creates a directory and its parents; succeeds when it already exists. */
export async function ensureDir(path: string, directory: Directory, fs: Pick<typeof Filesystem, 'mkdir'> = Filesystem): Promise<void> {
  try {
    await fs.mkdir({ path, directory, recursive: true })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (/exist/i.test(message)) return
    throw err
  }
}

export { Directory }

// ---------------------------------------------------------------------------------------------
// Exports (CSV, PDF): Documents/SeafarerAssistant/Exports on Android, a download on the web.

/** Folder under `Directory.Documents` (visible in the Files app, next to Backups). */
export const EXPORTS_DIR = 'SeafarerAssistant/Exports'

/**
 * A file name that is safe on every platform: letters, digits, `.`, `-`, `_` (other characters
 * become `-`), no leading dot, at most 120 characters, extension kept.
 */
export function safeExportFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+/, '')
    .replace(/\.{2,}/g, '.')
  const trimmed = cleaned.length > 120 ? cleaned.slice(cleaned.length - 120).replace(/^[.-]+/, '') : cleaned
  return trimmed || 'export'
}

export interface ExportDeps {
  fs?: Pick<typeof Filesystem, 'writeFile' | 'mkdir'> & Partial<Pick<typeof Filesystem, 'deleteFile'>>
  share?: ShareApi
  isNative?: () => boolean
  /** Web download (default: a Blob object URL and a temporary `<a download>`). */
  download?: (fileName: string, bytes: Bytes, mime: string) => void
}

export interface SavedExport {
  fileName: string
  /** Native file uri (Android). */
  uri?: string
  /** Web: offered as a download. */
  downloaded: boolean
}

function isNativeDefault(): boolean {
  return Capacitor.isNativePlatform()
}

/** Web: offers bytes as a download through a Blob object URL. */
export function downloadBytes(fileName: string, bytes: Bytes, mime: string, doc: Document = document): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }))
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
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

/**
 * Saves an export. Android: `Documents/SeafarerAssistant/Exports/<name>` (overwrites a file of the
 * same name). Web: a download. Returns where it went.
 */
export async function saveExportFile(fileName: string, data: Uint8Array, mime: string, deps: ExportDeps = {}): Promise<SavedExport> {
  const name = safeExportFileName(fileName)
  const bytes = toBytes(data)
  if (!(deps.isNative ?? isNativeDefault)()) {
    ;(deps.download ?? ((n, b, m) => downloadBytes(n, b, m)))(name, bytes, mime)
    return { fileName: name, downloaded: true }
  }
  const fs = deps.fs ?? Filesystem
  await ensureDir(EXPORTS_DIR, Directory.Documents, fs)
  const written = await fs.writeFile({ path: `${EXPORTS_DIR}/${name}`, directory: Directory.Documents, data: toBase64(bytes), recursive: true })
  return { fileName: name, uri: written.uri, downloaded: false }
}

// ---------------------------------------------------------------------------------------------
// Share copies: the share sheet needs a file uri, so the bytes are copied to Cache/share first.

/** Sub-folder of `Directory.Cache` that holds the copies handed to the share sheet. */
export const SHARE_CACHE_DIR = 'share'
/** Share copies older than this are removed at boot (`sweepShareCopies`). */
export const SHARE_COPY_MAX_AGE_MS = 24 * 60 * 60 * 1000

export interface ShareApi {
  share: (options: { title?: string; dialogTitle?: string; files?: string[] }) => Promise<unknown>
}

type ShareFs = Pick<typeof Filesystem, 'writeFile'> & Partial<Pick<typeof Filesystem, 'deleteFile'>>

function isShareCancel(err: unknown): boolean {
  return /cancel/i.test(err instanceof Error ? err.message : String(err))
}

async function removeShareCopy(fs: ShareFs, path: string): Promise<void> {
  try {
    await fs.deleteFile?.({ path, directory: Directory.Cache })
  } catch {
    // Best effort: the boot sweep removes it later.
  }
}

/**
 * Native: copies `bytes` to `Cache/share/<name>` and opens the share sheet with it. Returns false
 * when the sheet is closed without sharing. A copy that was not shared (closed, or the sheet
 * failed) is deleted at once. A shared copy is left for `sweepShareCopies` (removed after a day):
 * Android's sheet returns as soon as a target app opens, and that app (Drive, Bluetooth, mail)
 * may read the file later, so deleting it at once would break the share.
 */
export async function shareCacheCopy(name: string, bytes: Uint8Array, options: { title?: string; dialogTitle?: string }, fs: ShareFs, share: ShareApi): Promise<boolean> {
  const path = `${SHARE_CACHE_DIR}/${name}`
  const written = await fs.writeFile({ path, directory: Directory.Cache, data: toBase64(bytes), recursive: true })
  try {
    await share.share({ title: options.title, dialogTitle: options.dialogTitle, files: [written.uri] })
  } catch (err) {
    await removeShareCopy(fs, path)
    if (isShareCancel(err)) return false
    throw err
  }
  return true
}

/** Files in the cache root that older builds wrote for the share sheet (and camera leftovers). */
const LEGACY_CACHE_COPY = /\.(pdf|csv|seabak|jpe?g|png)$/i

export interface SweepDeps {
  fs?: Pick<typeof Filesystem, 'readdir' | 'deleteFile'>
  isNative?: () => boolean
  now?: () => number
  maxAgeMs?: number
}

/**
 * Boot maintenance: deletes share copies (and legacy copies in the cache root: exports, backups,
 * camera images) older than `maxAgeMs` (one day). Native only; never throws; returns the count.
 */
export async function sweepShareCopies(deps: SweepDeps = {}): Promise<number> {
  if (!(deps.isNative ?? isNativeDefault)()) return 0
  const fs = deps.fs ?? Filesystem
  const cutoff = (deps.now ?? Date.now)() - (deps.maxAgeMs ?? SHARE_COPY_MAX_AGE_MS)
  let removed = 0
  const sweep = async (dir: string, matches: (name: string) => boolean): Promise<void> => {
    let files: Awaited<ReturnType<typeof Filesystem.readdir>>['files']
    try {
      files = (await fs.readdir({ path: dir, directory: Directory.Cache })).files
    } catch {
      return // no such folder yet
    }
    for (const f of files) {
      if (f.type !== 'file' || !matches(f.name) || !(Number(f.mtime) < cutoff)) continue
      try {
        await fs.deleteFile({ path: dir ? `${dir}/${f.name}` : f.name, directory: Directory.Cache })
        removed += 1
      } catch {
        // Try again next boot.
      }
    }
  }
  await sweep(SHARE_CACHE_DIR, () => true)
  await sweep('', (name) => LEGACY_CACHE_COPY.test(name))
  return removed
}

/**
 * Best-effort delete of a temporary file the app was handed by a plugin (the camera's JPEG).
 * Only plain paths and `file://` uris: `content://` uris belong to other apps. Never throws.
 */
export async function removeTempFile(path: string | null | undefined, fs: Pick<typeof Filesystem, 'deleteFile'> = Filesystem): Promise<boolean> {
  if (!path || /^(content|https?|blob|data|capacitor):/i.test(path)) return false
  try {
    await fs.deleteFile({ path })
    return true
  } catch {
    return false
  }
}

/**
 * Opens the share sheet for an export (Android: a copy in `Cache/share`, see `shareCacheCopy`).
 * On the web it falls back to a download and returns false. Closing the share sheet is not an
 * error (false).
 */
export async function shareExportFile(
  fileName: string,
  data: Uint8Array,
  mime: string,
  options: { title?: string; dialogTitle?: string } = {},
  deps: ExportDeps = {},
): Promise<boolean> {
  const name = safeExportFileName(fileName)
  const bytes = toBytes(data)
  if (!(deps.isNative ?? isNativeDefault)()) {
    ;(deps.download ?? ((n, b, m) => downloadBytes(n, b, m)))(name, bytes, mime)
    return false
  }
  const fs = deps.fs ?? Filesystem
  const share = deps.share ?? (await import('@capacitor/share')).Share
  return shareCacheCopy(name, bytes, options, fs, share)
}
