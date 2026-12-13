import { describe, expect, it, vi } from 'vitest'
import { encodePlaceholderPng } from '@/lib/placeholderImage'
import { isAttachmentError } from './errors'
import { type ImageEncoder, MAX_ATTACHMENT_BYTES, SCAN_JPEG_QUALITY, SCAN_MAX_EDGE, fitWithin, prepareScan, sniffType } from './image'

const PDF = new TextEncoder().encode('%PDF-1.7\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\n%%EOF')
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16])
const fakeJpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 1, 2, 3])

describe('sniffType', () => {
  it('reads magic bytes, not names', () => {
    expect(sniffType(PDF)).toBe('pdf')
    expect(sniffType(JPEG)).toBe('jpeg')
    expect(sniffType(encodePlaceholderPng({ width: 4, height: 4, lines: [] }))).toBe('png')
    expect(sniffType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp')
    expect(sniffType(new TextEncoder().encode('GIF89a'))).toBe('gif')
    expect(sniffType(new TextEncoder().encode('MZ executable'))).toBe('unknown')
    expect(sniffType(new Uint8Array(0))).toBe('unknown')
  })
})

describe('fitWithin', () => {
  it('scales the longest side to 2000 px and never upscales', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 2000, height: 1500 })
    expect(fitWithin(3000, 4000)).toEqual({ width: 1500, height: 2000 })
    expect(fitWithin(1200, 800)).toEqual({ width: 1200, height: 800 })
    expect(fitWithin(10000, 10)).toEqual({ width: 2000, height: 2 })
    expect(fitWithin(0, 10)).toEqual({ width: 0, height: 0 })
    expect(SCAN_MAX_EDGE).toBe(2000)
    expect(SCAN_JPEG_QUALITY).toBeCloseTo(0.82)
  })
})

describe('prepareScan', () => {
  it('passes PDFs through unchanged', async () => {
    const encoder = vi.fn<ImageEncoder>()
    const out = await prepareScan({ bytes: PDF, fileName: 'coc.PDF', mime: 'application/octet-stream' }, { encoder })
    expect(out).toMatchObject({ mime: 'application/pdf', fileName: 'scan.pdf', compressed: false })
    expect(Array.from(out.bytes)).toEqual(Array.from(PDF))
    expect(encoder).not.toHaveBeenCalled()
  })

  it('re-encodes images as JPEG at 2000 px / 0.82 and renames them .jpg', async () => {
    const encoder = vi.fn<ImageEncoder>(async () => ({ bytes: fakeJpeg, width: 2000, height: 1500 }))
    const out = await prepareScan({ bytes: JPEG, fileName: 'IMG_0001.HEIC.jpeg' }, { encoder })
    expect(encoder).toHaveBeenCalledWith(expect.objectContaining({ mime: 'image/jpeg', maxEdge: 2000, quality: 0.82 }))
    expect(out).toMatchObject({ mime: 'image/jpeg', fileName: 'scan.jpg', compressed: true, width: 2000, height: 1500 })
  })

  it('trusts an image mime for formats it cannot sniff (e.g. HEIC) and lets the decoder decide', async () => {
    const encoder = vi.fn<ImageEncoder>(async () => ({ bytes: fakeJpeg, width: 10, height: 10 }))
    await prepareScan({ bytes: Uint8Array.from([0, 0, 0, 24, 102, 116, 121, 112]), fileName: 'x.heic', mime: 'image/heic' }, { encoder })
    expect(encoder).toHaveBeenCalledWith(expect.objectContaining({ mime: 'image/heic' }))
  })

  it('refuses other file types', async () => {
    const err = await prepareScan({ bytes: new TextEncoder().encode('MZ'), fileName: 'virus.exe', mime: 'application/x-msdownload' }).catch((e: unknown) => e)
    expect(isAttachmentError(err, 'unsupported_type')).toBe(true)
  })

  it('enforces the size caps with a clear error', async () => {
    const bigPdf = new Uint8Array(MAX_ATTACHMENT_BYTES + 1)
    bigPdf.set(PDF)
    const err = await prepareScan({ bytes: bigPdf, fileName: 'big.pdf' }).catch((e: unknown) => e)
    expect(isAttachmentError(err, 'too_large')).toBe(true)
    expect((err as { details: Record<string, unknown> }).details).toMatchObject({ limitBytes: MAX_ATTACHMENT_BYTES, sizeBytes: MAX_ATTACHMENT_BYTES + 1 })
    const huge = await prepareScan({ bytes: JPEG, fileName: 'a.jpg' }, { maxInputBytes: 3 }).catch((e: unknown) => e)
    expect(isAttachmentError(huge, 'too_large')).toBe(true)
    const stillBig = await prepareScan({ bytes: JPEG, fileName: 'a.jpg' }, { maxBytes: 3, encoder: async () => ({ bytes: fakeJpeg, width: 1, height: 1 }) }).catch((e: unknown) => e)
    expect(isAttachmentError(stillBig, 'too_large')).toBe(true)
  })

  it('reports decoder failures as decode_failed', async () => {
    const err = await prepareScan({ bytes: JPEG, fileName: 'a.jpg' }, { encoder: async () => Promise.reject(new Error('corrupt')) }).catch((e: unknown) => e)
    expect(isAttachmentError(err, 'decode_failed')).toBe(true)
    // The default encoder needs createImageBitmap, which jsdom lacks.
    const noDom = await prepareScan({ bytes: JPEG, fileName: 'a.jpg' }).catch((e: unknown) => e)
    expect(isAttachmentError(noDom, 'decode_failed')).toBe(true)
  })

  it('always uses a generic file name', async () => {
    expect((await prepareScan({ bytes: PDF, fileName: '../../etc/passwd' })).fileName).toBe('scan.pdf')
    // R2-13: the picked name never survives (it may hold a document number).
    expect((await prepareScan({ bytes: PDF, fileName: 'passport_P1234567A.pdf' })).fileName).toBe('scan.pdf')
    expect((await prepareScan({ bytes: PDF, fileName: '' })).fileName).toBe('scan.pdf')
  })
})
