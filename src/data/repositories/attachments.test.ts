import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { ValidationError } from '@/domain/errors'
import { makeTestDb, seedShip } from '@/test/utils'
import { addAttachment, getAttachment, listAllAttachments, listAttachmentsFor, removeAttachment, removeAttachmentsFor } from './attachments'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('attachmentsRepo', () => {
  it('adds metadata and lists per owner in creation order', async () => {
    const ship = await seedShip(db)
    const a = await addAttachment(db, { ownerTable: 'ship', ownerId: ship.id, kind: 'photo', fileName: 'bow.jpg', mime: 'image/jpeg', sizeBytes: 1234, sha256: 'A'.repeat(64) })
    const b = await addAttachment(db, { ownerTable: 'ship', ownerId: ship.id, kind: 'document', fileName: 'particulars.pdf' })
    expect(a).toMatchObject({ ownerTable: 'ship', ownerId: ship.id, kind: 'photo', fileName: 'bow.jpg', mime: 'image/jpeg', sizeBytes: 1234, sha256: 'a'.repeat(64) })
    expect(b).toMatchObject({ mime: 'application/octet-stream', sizeBytes: null, sha256: null })
    expect((await listAttachmentsFor(db, 'ship', ship.id)).map((x) => x.id)).toEqual([a.id, b.id])
    expect(await listAttachmentsFor(db, 'ship', 'other')).toEqual([])
    expect(await getAttachment(db, a.id)).toEqual(a)
    expect(await listAllAttachments(db)).toHaveLength(2)
  })

  it('validates owner table names and hashes', async () => {
    await expect(addAttachment(db, { ownerTable: 'ship; DROP TABLE ship', ownerId: 'x', kind: 'k', fileName: 'f' })).rejects.toBeInstanceOf(ValidationError)
    await expect(addAttachment(db, { ownerTable: 'ship', ownerId: '', kind: 'k', fileName: 'f' })).rejects.toBeInstanceOf(ValidationError)
    await expect(addAttachment(db, { ownerTable: 'ship', ownerId: 'x', kind: 'k', fileName: '' })).rejects.toBeInstanceOf(ValidationError)
    await expect(addAttachment(db, { ownerTable: 'ship', ownerId: 'x', kind: 'k', fileName: 'f', sha256: 'nothex' })).rejects.toBeInstanceOf(ValidationError)
    await expect(addAttachment(db, { ownerTable: 'ship', ownerId: 'x', kind: 'k', fileName: 'f', sizeBytes: -1 })).rejects.toBeInstanceOf(ValidationError)
  })

  it('removes one or all for an owner', async () => {
    const a = await addAttachment(db, { ownerTable: 'person', ownerId: 'p1', kind: 'k', fileName: 'one' })
    await addAttachment(db, { ownerTable: 'person', ownerId: 'p1', kind: 'k', fileName: 'two' })
    await addAttachment(db, { ownerTable: 'person', ownerId: 'p2', kind: 'k', fileName: 'three' })
    expect(await removeAttachment(db, a.id)).toBe(true)
    expect(await removeAttachment(db, a.id)).toBe(false)
    expect(await removeAttachmentsFor(db, 'person', 'p1')).toBe(1)
    expect(await listAllAttachments(db)).toHaveLength(1)
  })
})
