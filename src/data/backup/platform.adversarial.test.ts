/**
 * Web vs native branches of the storage and file-picking code, with @capacitor/core mocked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as CapacitorCore from '@capacitor/core'
import { Directory } from '@capacitor/filesystem'
import { fromBase64, toBase64 } from '@/data/platform/files'
import { BackupError } from './format'

const platform = vi.hoisted(() => ({ native: false }))
const picker = vi.hoisted(() => ({ pickFiles: vi.fn() }))

vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof CapacitorCore>()
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isNativePlatform: () => platform.native,
      getPlatform: () => (platform.native ? 'android' : 'web'),
    },
  }
})
vi.mock('@capawesome/capacitor-file-picker', () => ({ FilePicker: picker }))

const { AndroidBackupStore, WebBackupStore, createBackupStore, downloadBackup, shareBackup } = await import('./storage')
const { pickBackupFile } = await import('./index')

const NAME = 'seafarer-assistant-backup-20261212-120000.seabak'

beforeEach(() => {
  platform.native = false
  picker.pickFiles.mockReset()
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('platform selection', () => {
  it('createBackupStore picks Android on native and IndexedDB on web', () => {
    platform.native = true
    expect(createBackupStore()).toBeInstanceOf(AndroidBackupStore)
    platform.native = false
    expect(createBackupStore()).toBeInstanceOf(WebBackupStore)
  })

  it('downloadBackup is a no-op on native and rejects unsafe names on web', () => {
    platform.native = true
    expect(downloadBackup(NAME, new Uint8Array([1]))).toBe(false)
    platform.native = false
    expect(() => downloadBackup('../x.seabak', new Uint8Array([1]))).toThrow(BackupError)
  })

  it('shareBackup returns false on web without touching the filesystem', async () => {
    const fs = { writeFile: vi.fn() }
    expect(await shareBackup(NAME, new Uint8Array([1]), {}, { fs: fs as never })).toBe(false)
    expect(fs.writeFile).not.toHaveBeenCalled()
  })

  it('shareBackup: a cancelled sheet is false, any other failure is thrown', async () => {
    platform.native = true
    const fs = { writeFile: vi.fn(async () => ({ uri: 'file:///cache/x' })) }
    const cancelled = { share: vi.fn(async () => Promise.reject(new Error('Share canceled'))) }
    expect(await shareBackup(NAME, new Uint8Array([1]), {}, { fs, share: cancelled as never })).toBe(false)
    expect(fs.writeFile).toHaveBeenCalledWith(expect.objectContaining({ directory: Directory.Cache, path: `share/${NAME}` }))
    const broken = { share: vi.fn(async () => Promise.reject(new Error('No activity found'))) }
    await expect(shareBackup(NAME, new Uint8Array([1]), {}, { fs, share: broken as never })).rejects.toThrow('No activity found')
  })
})

describe('AndroidBackupStore failures', () => {
  function fs(overrides: Record<string, unknown> = {}) {
    const files = new Map<string, string>()
    return {
      files,
      api: {
        mkdir: vi.fn(async () => undefined),
        writeFile: vi.fn(async ({ path, data }: { path: string; data: string }) => {
          files.set(path, data)
          return { uri: `file:///${path}` }
        }),
        readFile: vi.fn(async ({ path }: { path: string }) => ({ data: files.get(path) ?? '' })),
        deleteFile: vi.fn(async () => undefined),
        readdir: vi.fn(async () => ({ files: [] })),
        ...overrides,
      },
    }
  }

  it('a permission error when creating the folder becomes a typed storage error', async () => {
    const { api } = fs({ mkdir: vi.fn(async () => Promise.reject(new Error('Permission denial'))) })
    const store = new AndroidBackupStore(api as never)
    const err = await store.save(NAME, new Uint8Array([1])).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(BackupError)
    expect((err as BackupError).code).toBe('storage')
    expect((err as BackupError).message).toContain('Permission denial')
  })

  it('a 3 MB binary file round-trips through base64 unchanged', async () => {
    const { api, files } = fs()
    const store = new AndroidBackupStore(api as never)
    const big = new Uint8Array(3 * 1024 * 1024)
    for (let i = 0; i < big.length; i += 65536) crypto.getRandomValues(big.subarray(i, Math.min(big.length, i + 65536)))
    await store.save(NAME, big)
    const stored = files.get(`SeafarerAssistant/Backups/${NAME}`) ?? ''
    expect(stored).toBe(toBase64(big))
    const back = await store.read(NAME)
    expect(back.length).toBe(big.length)
    expect(back.every((b, i) => b === big[i])).toBe(true)
    expect(fromBase64(stored).length).toBe(big.length)
  })

  it('list ignores folders and foreign files', async () => {
    const { api } = fs({
      readdir: vi.fn(async () => ({
        files: [
          { name: NAME, type: 'file', size: 3, mtime: 0, uri: 'u1' },
          { name: 'seafarer-assistant-backup-20261212-120000.seabak.tmp', type: 'file', size: 3, mtime: 0, uri: 'u2' },
          { name: 'seafarer-assistant-backup-20261211-120000.seabak', type: 'directory', size: 0, mtime: 0, uri: 'u3' },
          { name: 'notes.txt', type: 'file', size: 1, mtime: 0, uri: 'u4' },
        ],
      })),
    })
    const listed = await new AndroidBackupStore(api as never).list()
    expect(listed.map((b) => b.fileName)).toEqual([NAME])
  })
})

describe('pickBackupFile', () => {
  it('native: a cancelled picker resolves null; an empty result resolves null', async () => {
    platform.native = true
    picker.pickFiles.mockRejectedValueOnce(new Error('pickFiles canceled.'))
    expect(await pickBackupFile()).toBeNull()
    picker.pickFiles.mockResolvedValueOnce({ files: [] })
    expect(await pickBackupFile()).toBeNull()
  })

  it('native: returns the picked bytes; other errors propagate', async () => {
    platform.native = true
    picker.pickFiles.mockResolvedValueOnce({ files: [{ name: NAME, data: toBase64(new Uint8Array([80, 75, 3, 4])), mimeType: '', size: 4 }] })
    const picked = await pickBackupFile()
    expect(picked?.fileName).toBe(NAME)
    expect(Array.from(picked?.bytes ?? [])).toEqual([80, 75, 3, 4])
    picker.pickFiles.mockRejectedValueOnce(new Error('Permission denied'))
    await expect(pickBackupFile()).rejects.toThrow('Permission denied')
  })
})
