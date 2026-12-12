/**
 * Thin, binary-safe file helpers shared by backup/restore (docs/architecture.md §8).
 * Native file access goes through @capacitor/filesystem; nothing here touches the network.
 */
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
