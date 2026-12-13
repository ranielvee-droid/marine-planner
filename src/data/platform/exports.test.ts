import { describe, expect, it, vi } from 'vitest'
import { Directory } from '@capacitor/filesystem'
import { EXPORTS_DIR, safeExportFileName, saveExportFile, shareExportFile } from './files'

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
  it('Android: writes to the cache and opens the share sheet; closing it is not an error', async () => {
    const fs = { mkdir: vi.fn(), writeFile: vi.fn(async () => ({ uri: 'file:///cache/cv.pdf' })) }
    const share = { share: vi.fn(async () => ({})) }
    expect(await shareExportFile('cv.pdf', BYTES, 'application/pdf', { title: 'CV' }, { isNative: () => true, fs, share })).toBe(true)
    expect(fs.writeFile).toHaveBeenCalledWith({ path: 'cv.pdf', directory: Directory.Cache, data: 'AQID' })
    expect(share.share).toHaveBeenCalledWith({ title: 'CV', dialogTitle: undefined, files: ['file:///cache/cv.pdf'] })
    share.share.mockRejectedValueOnce(new Error('Share canceled'))
    expect(await shareExportFile('cv.pdf', BYTES, 'application/pdf', {}, { isNative: () => true, fs, share })).toBe(false)
    share.share.mockRejectedValueOnce(new Error('boom'))
    await expect(shareExportFile('cv.pdf', BYTES, 'application/pdf', {}, { isNative: () => true, fs, share })).rejects.toThrow('boom')
  })

  it('web: falls back to a download and returns false', async () => {
    const download = vi.fn()
    expect(await shareExportFile('cv.pdf', BYTES, 'application/pdf', {}, { isNative: () => false, download })).toBe(false)
    expect(download).toHaveBeenCalledOnce()
  })
})
