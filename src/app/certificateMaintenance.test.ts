import { afterEach, describe, expect, it } from 'vitest'

import { MemoryAttachmentStore, setDefaultAttachmentStore, type AttachmentFileStore } from '@/data/attachments'
import { makeTestDb } from '@/test/utils'

import { runCertificateMaintenance } from './boot'

afterEach(() => setDefaultAttachmentStore(null))

describe('runCertificateMaintenance (boot)', () => {
  it('removes attachment files no row refers to', async () => {
    const db = await makeTestDb()
    const store = new MemoryAttachmentStore()
    await store.write('orphan-file', new Uint8Array([1, 2, 3]))
    setDefaultAttachmentStore(store)
    await runCertificateMaintenance(db)
    expect(store.files.has('orphan-file')).toBe(false)
    await db.close()
  })

  it('never throws when the file store fails', async () => {
    const db = await makeTestDb()
    const broken: AttachmentFileStore = {
      kind: 'memory',
      write: () => Promise.reject(new Error('disk')),
      read: () => Promise.reject(new Error('disk')),
      remove: () => Promise.reject(new Error('disk')),
      list: () => Promise.reject(new Error('disk')),
    }
    setDefaultAttachmentStore(broken)
    await expect(runCertificateMaintenance(db)).resolves.toBeUndefined()
    await db.close()
  })
})
