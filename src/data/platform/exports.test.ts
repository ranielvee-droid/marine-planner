import { describe, expect, it, vi } from 'vitest'
import { Directory } from '@capacitor/filesystem'
import { EXPORTS_DIR, SHARE_CACHE_DIR, SHARE_COPY_MAX_AGE_MS, removeTempFile, safeExportFileName, saveExportFile, shareExportFile, sweepShareCopies } from './files'

const BYTES = Uint8Array.from([1, 2, 3])

describe('safeExportFileName', () => {
  it('keeps safe names, replaces the rest, strips leading dots and accents', () => {
    expect(safeExportFileName('certificates-2026-12-13.pdf')).toBe('certificates-2026-12-13.pdf')
    expect(safeExportFileName('CV Señor Niño.pdf')).toBe('CV-Senor-Nino.pdf')
    expect(safeExportFileName('../../etc/passwd')).toBe('etc-passwd')
    expect(safeExportFileName('...')).toBe('export')
    expect(safeExportFileName('')).toBe('export')
    expect(safeExportFileName(`${'x'.repeat(200)}.csv`)).toHaveLength(120)
    expect(safeExportFileName(`${'x'.repeat(200)}.csv`).endsWith('.csv')).toBe(true)
  })
})

describe('saveExportFile', () => {
  it('Android: writes to Documents/SeafarerAssistant/Exports', async () => {
    const fs = { mkdir: vi.fn(async () => undefined), writeFile: vi.fn(async () => ({ uri: 'file:///Documents/x' })) }
    const saved = await saveExportFile('Register.csv', BYTES, 'text/csv', { isNative: () => true, fs })
    expect(saved).toEqual({ fileName: 'Register.csv', uri: 'file:///Documents/x', downloaded: false })
    expect(fs.mkdir).toHaveBeenCalledWith({ path: EXPORTS_DIR, directory: Directory.Documents, recursive: true })
    expect(fs.writeFile).toHaveBeenCalledWith({ path: `${EXPORTS_DIR}/Register.csv`, directory: Directory.Documents, data: 'AQID', recursive: true })
  })

  it('web: offers a download', async () => {
    const download = vi.fn()
    expect(await saveExportFile('a b.pdf', BYTES, 'application/pdf', { isNative: () => false, download })).toEqual({ fileName: 'a-b.pdf', downloaded: true })
    expect(download).toHaveBeenCalledWith('a-b.pdf', expect.any(Uint8Array), 'application/pdf')
  })
})

describe('shareExportFile', () => {
  it('Android: writes to Cache/share and opens the share sheet; closing it is not an error', async () => {
    const fs = { mkdir: vi.fn(), writeFile: vi.fn(async () => ({ uri: 'file:///cache/share/cv.pdf' })), deleteFile: vi.fn(async () => undefined) }
    const share = { share: vi.fn(async () => ({})) }
    expect(await shareExportFile('cv.pdf', BYTES, 'application/pdf', { title: 'CV' }, { isNative: () => true, fs, share })).toBe(true)
    expect(fs.writeFile).toHaveBeenCalledWith({ path: `${SHARE_CACHE_DIR}/cv.pdf`, directory: Directory.Cache, data: 'AQID', recursive: true })
    expect(share.share).toHaveBeenCalledWith({ title: 'CV', dialogTitle: undefined, files: ['file:///cache/share/cv.pdf'] })
    // Shared: the receiving app may still read it; the boot sweep removes it later.
    expect(fs.deleteFile).not.toHaveBeenCalled()
    share.share.mockRejectedValueOnce(new Error('Share canceled'))
    expect(await shareExportFile('cv.pdf', BYTES, 'application/pdf', {}, { isNative: () => true, fs, share })).toBe(false)
    expect(fs.deleteFile).toHaveBeenLastCalledWith({ path: `${SHARE_CACHE_DIR}/cv.pdf`, directory: Directory.Cache })
    share.share.mockRejectedValueOnce(new Error('boom'))
    await expect(shareExportFile('cv.pdf', BYTES, 'application/pdf', {}, { isNative: () => true, fs, share })).rejects.toThrow('boom')
    expect(fs.deleteFile).toHaveBeenCalledTimes(2)
  })

  it('web: falls back to a download and returns false', async () => {
    const download = vi.fn()
    expect(await shareExportFile('cv.pdf', BYTES, 'application/pdf', {}, { isNative: () => false, download })).toBe(false)
    expect(download).toHaveBeenCalledOnce()
  })
})

describe('sweepShareCopies (boot)', () => {
  const NOW = 1_800_000_000_000
  const old = NOW - SHARE_COPY_MAX_AGE_MS - 1
  const fresh = NOW - 60_000

  it('deletes share copies older than a day, and legacy copies in the cache root', async () => {
    const listing: Record<string, Array<{ name: string; type: 'file' | 'directory'; mtime: number }>> = {
      [SHARE_CACHE_DIR]: [
        { name: 'cv.pdf', type: 'file', mtime: old },
        { name: 'register.csv', type: 'file', mtime: fresh },
      ],
      '': [
        { name: 'seafarer-backup-20261201-000000.seabak', type: 'file', mtime: old },
        { name: 'IMG_0001.jpg', type: 'file', mtime: old },
        { name: 'WebView', type: 'directory', mtime: old },
        { name: 'other.bin', type: 'file', mtime: old },
        { name: 'new.pdf', type: 'file', mtime: fresh },
        { name: SHARE_CACHE_DIR, type: 'directory', mtime: old },
      ],
    }
    const fs = {
      readdir: vi.fn(async ({ path }: { path: string }) => ({ files: (listing[path] ?? []).map((f) => ({ ...f, size: 1, uri: `file:///cache/${f.name}` })) })),
      deleteFile: vi.fn(async () => undefined),
    }
    expect(await sweepShareCopies({ fs: fs as never, isNative: () => true, now: () => NOW })).toBe(3)
    expect(fs.deleteFile.mock.calls.map((c) => (c as unknown as [{ path: string }])[0].path)).toEqual([
      `${SHARE_CACHE_DIR}/cv.pdf`,
      'seafarer-backup-20261201-000000.seabak',
      'IMG_0001.jpg',
    ])
  })

  it('is a no-op on the web and never throws', async () => {
    expect(await sweepShareCopies({ isNative: () => false })).toBe(0)
    const fs = { readdir: vi.fn(async () => Promise.reject(new Error('no dir'))), deleteFile: vi.fn() }
    expect(await sweepShareCopies({ fs: fs as never, isNative: () => true, now: () => NOW })).toBe(0)
  })
})

describe('removeTempFile', () => {
  it('deletes plain paths and file uris, never content uris, and never throws', async () => {
    const fs = { deleteFile: vi.fn(async () => undefined) }
    expect(await removeTempFile('/data/user/0/app/cache/IMG_1.jpg', fs)).toBe(true)
    expect(await removeTempFile('file:///data/user/0/app/cache/IMG_2.jpg', fs)).toBe(true)
    expect(await removeTempFile('content://media/external/images/1', fs)).toBe(false)
    expect(await removeTempFile(undefined, fs)).toBe(false)
    expect(fs.deleteFile).toHaveBeenCalledTimes(2)
    fs.deleteFile.mockRejectedValueOnce(new Error('gone'))
    expect(await removeTempFile('/x.jpg', fs)).toBe(false)
  })
})
