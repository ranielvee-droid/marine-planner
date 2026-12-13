import { afterEach, describe, expect, it } from 'vitest'
import { Directory } from '@capacitor/filesystem'
import { isAttachmentError } from './errors'
import { AndroidAttachmentStore, type AttachmentFilesystemApi, MemoryAttachmentStore, WebAttachmentStore, getDefaultAttachmentStore, setDefaultAttachmentStore } from './store'

const BYTES = Uint8Array.from([0, 1, 2, 250, 255])

/** In-memory stand-in for @capacitor/filesystem (base64 in, base64 out). */
function fakeFs(): AttachmentFilesystemApi & { files: Map<string, string>; dirs: Set<string> } {
  const files = new Map<string, string>()
  const dirs = new Set<string>()
  const key = (o: { path: string; directory?: Directory }): string => `${o.directory ?? ''}:${o.path}`
  return {
    files,
    dirs,
    mkdir: async (o) => {
      dirs.add(key(o))
    },
    writeFile: async (o) => {
      files.set(key(o), String(o.data))
      return { uri: `file:///data/${o.path}` }
    },
    readFile: async (o) => {
      const data = files.get(key(o))
      if (data === undefined) throw new Error('File does not exist.')
      return { data }
    },
    deleteFile: async (o) => {
      if (!files.delete(key(o))) throw new Error('File does not exist')
    },
    readdir: async (o) => {
      const prefix = `${key(o)}/`
      const names = [...files.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length))
      if (names.length === 0 && !dirs.has(key(o))) throw new Error('Folder does not exist.')
      return { files: [...names.map((name) => ({ name, type: 'file' as const, size: 1, ctime: 0, mtime: 0, uri: '' })), { name: 'sub', type: 'directory' as const, size: 0, ctime: 0, mtime: 0, uri: '' }] }
    },
  }
}

const stores: WebAttachmentStore[] = []
afterEach(async () => {
  for (const s of stores.splice(0)) await s.close()
  setDefaultAttachmentStore(null)
})

describe.each([
  ['memory', () => new MemoryAttachmentStore()],
  [
    'web (IndexedDB)',
    () => {
      const s = new WebAttachmentStore(indexedDB, `test-attachments-${Math.random()}`)
      stores.push(s)
      return s
    },
  ],
  ['android (Filesystem)', () => new AndroidAttachmentStore(fakeFs())],
])('%s attachment store', (_name, make) => {
  it('writes, reads, lists and removes bytes by id', async () => {
    const store = make()
    expect(await store.read('a1')).toBeNull()
    expect(await store.list()).toEqual([])
    await store.write('a1', BYTES)
    await store.write('a2', new Uint8Array(0))
    expect(Array.from((await store.read('a1')) ?? [])).toEqual(Array.from(BYTES))
    expect((await store.read('a2'))?.length).toBe(0)
    expect((await store.list()).sort()).toEqual(['a1', 'a2'])
    await store.write('a1', Uint8Array.from([9]))
    expect(Array.from((await store.read('a1')) ?? [])).toEqual([9])
    await store.remove('a1')
    await store.remove('a1') // removing twice is fine
    expect(await store.read('a1')).toBeNull()
    expect(await store.list()).toEqual(['a2'])
  })

  it('refuses ids that are not safe file names', async () => {
    const store = make()
    for (const id of ['../x', 'a/b', '', 'a.b', 'x'.repeat(65)]) {
      const err = await store.write(id, BYTES).catch((e: unknown) => e)
      expect(isAttachmentError(err, 'invalid_id'), id).toBe(true)
    }
  })

  it('returns copies (callers cannot change stored bytes)', async () => {
    const store = make()
    const input = Uint8Array.from([1, 2, 3])
    await store.write('c', input)
    input[0] = 99
    const out = await store.read('c')
    if (out) out[1] = 99
    expect(Array.from((await store.read('c')) ?? [])).toEqual([1, 2, 3])
  })
})

describe('AndroidAttachmentStore', () => {
  it('uses Directory.Data/attachments/<id>', async () => {
    const fs = fakeFs()
    await new AndroidAttachmentStore(fs).write('abc', BYTES)
    expect([...fs.files.keys()]).toEqual([`${Directory.Data}:attachments/abc`])
  })

  it('wraps other file-system errors as storage errors', async () => {
    const fs = fakeFs()
    fs.readFile = async () => {
      throw new Error('Permission denied')
    }
    const err = await new AndroidAttachmentStore(fs).read('abc').catch((e: unknown) => e)
    expect(isAttachmentError(err, 'storage')).toBe(true)
  })
})

describe('default store', () => {
  it('is the web store in tests and can be swapped', () => {
    expect(getDefaultAttachmentStore().kind).toBe('web')
    const memory = new MemoryAttachmentStore()
    setDefaultAttachmentStore(memory)
    expect(getDefaultAttachmentStore()).toBe(memory)
  })
})
