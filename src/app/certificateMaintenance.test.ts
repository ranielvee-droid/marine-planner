import { afterEach, describe, expect, it, vi } from 'vitest'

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

  it('sweeps old share copies, and a failing sweep does not stop the rest', async () => {
    const db = await makeTestDb()
    setDefaultAttachmentStore(new MemoryAttachmentStore())
    const sweep = vi.fn(async () => 2)
    await runCertificateMaintenance(db, { sweepShareCopies: sweep })
    expect(sweep).toHaveBeenCalledTimes(1)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(runCertificateMaintenance(db, { sweepShareCopies: () => Promise.reject(new Error('fs')) })).resolves.toBeUndefined()
    vi.restoreAllMocks()
    await db.close()
  })
})
