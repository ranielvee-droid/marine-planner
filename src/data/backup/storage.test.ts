import { IDBFactory } from 'fake-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Directory } from '@capacitor/filesystem'
import { fromBase64, toBase64 } from '@/data/platform/files'
import { BackupError } from './format'
import { AndroidBackupStore, type BackupStore, type FilesystemApi, MemoryBackupStore, WebBackupStore, downloadBackup, shareBackup } from './storage'

const name = (day: number, suffix = ''): string => `seafarer-assistant-backup-202612${String(day).padStart(2, '0')}-120000${suffix}.seabak`
const bytes = (...values: number[]): Uint8Array => new Uint8Array(values)

/** In-memory stand-in for @capacitor/filesystem with the plugin's real method shapes. */
function fakeFs() {
  const files = new Map<string, string>()
  const dirs = new Set<string>()
  const key = (directory: Directory | undefined, path: string): string => `${directory ?? ''}:${path}`
  const fs = {
    mkdir: vi.fn(async ({ path, directory }: { path: string; directory?: Directory }) => {
      if (dirs.has(key(directory, path))) throw new Error('Directory exists')
      dirs.add(key(directory, path))
    }),
    writeFile: vi.fn(async ({ path, directory, data }: { path: string; directory?: Directory; data: string | Blob }) => {
      files.set(key(directory, path), data as string)
      return { uri: `file:///${directory}/${path}` }
    }),
    readFile: vi.fn(async ({ path, directory }: { path: string; directory?: Directory }) => {
      const data = files.get(key(directory, path))
      if (data === undefined) throw new Error('File does not exist')
      return { data }
    }),
    deleteFile: vi.fn(async ({ path, directory }: { path: string; directory?: Directory }) => {
      if (!files.delete(key(directory, path))) throw new Error('File does not exist')
    }),
    readdir: vi.fn(async ({ path, directory }: { path: string; directory?: Directory }) => {
      if (!dirs.has(key(directory, path))) throw new Error('Directory does not exist')
      const prefix = key(directory, `${path}/`)
      return {
        files: [...files.entries()]
          .filter(([k]) => k.startsWith(prefix))
          .map(([k, data]) => ({ name: k.slice(prefix.length), type: 'file' as const, size: fromBase64(data).length, mtime: 0, uri: `file:///${k}` })),
      }
    }),
  }
  return { fs, files }
}

async function exerciseStore(store: BackupStore): Promise<void> {
  expect(await store.list()).toEqual([])
  await store.save(name(10), bytes(1, 2, 3))
  await store.save(name(12), bytes(4, 5))
  await store.save(name(11), bytes(6))
  const listed = await store.list()
  expect(listed.map((b) => b.fileName)).toEqual([name(12), name(11), name(10)])
  expect(listed[0]).toMatchObject({ sizeBytes: 2, createdAt: '2026-12-12T12:00:00.000Z' })
  expect(Array.from(await store.read(name(10)))).toEqual([1, 2, 3])
  await store.remove(name(11))
  expect((await store.list()).map((b) => b.fileName)).toEqual([name(12), name(10)])
  await expect(store.save('../escape.seabak', bytes(1))).rejects.toBeInstanceOf(BackupError)
}

describe('WebBackupStore (IndexedDB)', () => {
  let store: WebBackupStore
  afterEach(async () => {
    await store.close()
  })

  it('saves, lists newest first, reads and removes', async () => {
    store = new WebBackupStore(new IDBFactory())
    await exerciseStore(store)
    await expect(store.read(name(1))).rejects.toMatchObject({ code: 'storage' })
  })

  it('keeps data across connections and prunes to the newest N', async () => {
    const factory = new IDBFactory()
    store = new WebBackupStore(factory)
    for (let d = 1; d <= 9; d += 1) await store.save(name(d), bytes(d))
    await store.close()
    store = new WebBackupStore(factory)
    const removed = await store.prune(7)
    expect(removed.sort()).toEqual([name(1), name(2)])
    expect((await store.list()).map((b) => b.fileName)).toEqual([9, 8, 7, 6, 5, 4, 3].map((d) => name(d)))
  })

  it('ignores non-backup names in list and prune', async () => {
    store = new WebBackupStore(new IDBFactory())
    await store.save('notes.txt', bytes(1))
    await store.save(name(1), bytes(1))
    expect(await store.prune(0)).toEqual([name(1)])
    expect(Array.from(await store.read('notes.txt'))).toEqual([1])
  })
})

describe('AndroidBackupStore', () => {
  it('writes base64 into Documents/SeafarerAssistant/Backups and reads it back', async () => {
    const { fs, files } = fakeFs()
    const store = new AndroidBackupStore(fs as unknown as FilesystemApi)
    const saved = await store.save(name(5), bytes(0, 255, 7))
    expect(saved.uri).toBe(`file:///DOCUMENTS/SeafarerAssistant/Backups/${name(5)}`)
    expect(fs.mkdir).toHaveBeenCalledWith({ path: 'SeafarerAssistant/Backups', directory: Directory.Documents, recursive: true })
    expect(files.get(`DOCUMENTS:SeafarerAssistant/Backups/${name(5)}`)).toBe(toBase64(bytes(0, 255, 7)))
    // Saving again succeeds even though the folder now exists.
    await store.save(name(6), bytes(1))
    expect((await store.list()).map((b) => b.fileName)).toEqual([name(6), name(5)])
  })

  it('passes the shared store contract and prunes', async () => {
    const { fs } = fakeFs()
    const store = new AndroidBackupStore(fs as unknown as FilesystemApi)
    await exerciseStore(store)
    await store.save(name(13), bytes(1))
    expect(await store.prune(1)).toEqual([name(12), name(10)])
  })

  it('lists nothing before the folder exists and wraps errors', async () => {
    const { fs } = fakeFs()
    const store = new AndroidBackupStore(fs as unknown as FilesystemApi)
    expect(await store.list()).toEqual([])
    await expect(store.read(name(1))).rejects.toMatchObject({ code: 'storage' })
    fs.writeFile.mockRejectedValueOnce(new Error('No space left'))
    await expect(store.save(name(1), bytes(1))).rejects.toThrow(/No space left/)
  })
})

describe('MemoryBackupStore', () => {
  it('passes the shared store contract', async () => {
    await exerciseStore(new MemoryBackupStore())
  })
})

describe('downloadBackup / shareBackup', () => {
  it('downloads through a Blob object URL on web', () => {
    vi.useFakeTimers()
    const create = vi.fn(() => 'blob:local/1')
    const revoke = vi.fn()
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    expect(downloadBackup(name(1), bytes(1, 2))).toBe(true)
    expect(create).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(document.querySelector('a[download]')).toBeNull()
    vi.advanceTimersByTime(1000)
    expect(revoke).toHaveBeenCalledWith('blob:local/1')
    click.mockRestore()
    vi.useRealTimers()
  })

  it('is a no-op on web and shares a cached copy on native', async () => {
    expect(await shareBackup(name(1), bytes(1))).toBe(false)
    const fs = { writeFile: vi.fn(async () => ({ uri: 'file:///cache/x.seabak' })) }
    const share = { share: vi.fn(async () => ({})) }
    const deps = { fs: fs as never, share: share as never, isNative: () => true }
    expect(await shareBackup(name(1), bytes(1), { dialogTitle: 'Share' }, deps)).toBe(true)
    expect(fs.writeFile).toHaveBeenCalledWith({ path: `share/${name(1)}`, directory: Directory.Cache, data: toBase64(bytes(1)), recursive: true })
    expect(share.share).toHaveBeenCalledWith({ title: undefined, dialogTitle: 'Share', files: ['file:///cache/x.seabak'] })
    share.share.mockRejectedValueOnce(new Error('Share canceled'))
    expect(await shareBackup(name(1), bytes(1), {}, deps)).toBe(false)
  })
})
