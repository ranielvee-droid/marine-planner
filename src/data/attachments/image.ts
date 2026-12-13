/**
 * Scan and photo preparation before storing: images are re-encoded as JPEG with the longest side
 * at most 2000 px at quality 0.82 (legible scans, a few hundred KB, and the re-encode drops EXIF
 * data such as GPS position). PDFs pass through unchanged. Both are held to a size cap.
 */
import { type Bytes, toBytes } from '@/data/platform/files'
import { AttachmentError } from './errors'

export const SCAN_MAX_EDGE = 2000
export const SCAN_JPEG_QUALITY = 0.82
/** Largest file stored (after compression). */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
/** Largest image accepted for compression (a phone photo is 3–12 MB). */
export const MAX_IMAGE_INPUT_BYTES = 40 * 1024 * 1024

export type SniffedType = 'pdf' | 'jpeg' | 'png' | 'webp' | 'gif' | 'unknown'

/** File type from the first bytes (the extension and the picker's mime are not trusted). */
export function sniffType(bytes: Uint8Array): SniffedType {
  const b = (i: number): number => bytes[i] ?? -1
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return 'pdf' // %PDF
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'jpeg'
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return 'png'
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50) return 'webp'
  if (b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46) return 'gif'
  return 'unknown'
}

/** Target size that keeps the aspect ratio with the longest side at most `maxEdge` (never upscales). */
export function fitWithin(width: number, height: number, maxEdge: number = SCAN_MAX_EDGE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 }
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Re-encodes an image as JPEG; the default uses the browser's image decoder and a canvas. */
export type ImageEncoder = (input: { bytes: Bytes; mime: string; maxEdge: number; quality: number }) => Promise<{ bytes: Bytes; width: number; height: number }>

export interface PreparedFile {
  bytes: Bytes
  mime: string
  fileName: string
  /** True when the bytes were re-encoded. */
  compressed: boolean
  width?: number
  height?: number
}

export interface PrepareOptions {
  maxBytes?: number
  maxInputBytes?: number
  maxEdge?: number
  quality?: number
  encoder?: ImageEncoder
}

function withExtension(fileName: string, ext: string): string {
  const base = (fileName || 'scan').replace(/[/\\]/g, '_').replace(/\.[A-Za-z0-9]{1,5}$/, '')
  return `${base.slice(0, 200) || 'scan'}.${ext}`
}

function tooLarge(sizeBytes: number, limitBytes: number): AttachmentError {
  return new AttachmentError('too_large', `File is ${sizeBytes} bytes; the limit is ${limitBytes} bytes`, { sizeBytes, limitBytes })
}

/**
 * Prepares a picked file for `saveAttachmentFile`: PDFs unchanged, images compressed to JPEG.
 * Throws `AttachmentError` ('too_large' | 'unsupported_type' | 'decode_failed').
 */
export async function prepareScan(input: { bytes: Uint8Array; fileName: string; mime?: string }, options: PrepareOptions = {}): Promise<PreparedFile> {
  const maxBytes = options.maxBytes ?? MAX_ATTACHMENT_BYTES
  const bytes = toBytes(input.bytes)
  const type = sniffType(bytes)
  if (type === 'pdf') {
    if (bytes.length > maxBytes) throw tooLarge(bytes.length, maxBytes)
    return { bytes, mime: 'application/pdf', fileName: withExtension(input.fileName, 'pdf'), compressed: false }
  }
  const declaredImage = typeof input.mime === 'string' && input.mime.startsWith('image/')
  if (type === 'unknown' && !declaredImage) {
    throw new AttachmentError('unsupported_type', 'Only images (JPEG, PNG, WebP) and PDF files can be attached', { mime: input.mime ?? null })
  }
  const maxInput = options.maxInputBytes ?? MAX_IMAGE_INPUT_BYTES
  if (bytes.length > maxInput) throw tooLarge(bytes.length, maxInput)
  const encoder = options.encoder ?? browserJpegEncoder
  let encoded: Awaited<ReturnType<ImageEncoder>>
  try {
    encoded = await encoder({
      bytes,
      mime: type === 'unknown' ? (input.mime ?? 'application/octet-stream') : `image/${type}`,
      maxEdge: options.maxEdge ?? SCAN_MAX_EDGE,
      quality: options.quality ?? SCAN_JPEG_QUALITY,
    })
  } catch (err) {
    if (err instanceof AttachmentError) throw err
    throw new AttachmentError('decode_failed', `The image could not be read: ${err instanceof Error ? err.message : String(err)}`, {}, err)
  }
  if (encoded.bytes.length > maxBytes) throw tooLarge(encoded.bytes.length, maxBytes)
  return { bytes: encoded.bytes, mime: 'image/jpeg', fileName: withExtension(input.fileName, 'jpg'), compressed: true, width: encoded.width, height: encoded.height }
}

/** Default encoder: `createImageBitmap` (EXIF orientation applied) → canvas → JPEG blob. */
export const browserJpegEncoder: ImageEncoder = async ({ bytes, mime, maxEdge, quality }) => {
  if (typeof createImageBitmap !== 'function') throw new AttachmentError('decode_failed', 'This browser cannot decode images')
  const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }), { imageOrientation: 'from-image' })
  try {
    const size = fitWithin(bitmap.width, bitmap.height, maxEdge)
    if (size.width === 0) throw new AttachmentError('decode_failed', 'The image is empty')
    let blob: Blob | null
    if (typeof OffscreenCanvas === 'function') {
      const canvas = new OffscreenCanvas(size.width, size.height)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new AttachmentError('decode_failed', 'No 2D canvas')
      paint(ctx, bitmap, size)
      blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
    } else {
      const canvas = document.createElement('canvas')
      canvas.width = size.width
      canvas.height = size.height
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new AttachmentError('decode_failed', 'No 2D canvas')
      paint(ctx, bitmap, size)
      blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    }
    if (!blob) throw new AttachmentError('decode_failed', 'The image could not be encoded')
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ...size }
  } finally {
    bitmap.close()
  }
}

function paint(ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, bitmap: ImageBitmap, size: { width: number; height: number }): void {
  // White behind transparent PNGs (JPEG has no alpha; black would hide dark text).
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size.width, size.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, size.width, size.height)
}
