import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { listAllAttachments } from '@/data/repositories/attachments'
import { ensureDefaultChecklistTemplates, listChecklistTemplateItems } from '@/data/repositories/checklists'
import { createDefect } from '@/data/repositories/defects'
import { createLsaItem, listLsaItemPhotos } from '@/data/repositories/lsaItems'
import { createShipCertificate } from '@/data/repositories/shipCertificates'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { encodePlaceholderPng } from '@/lib/placeholderImage'
import { makeTestDb, seedShip } from '@/test/utils'
import { findOrphans } from './service'
import {
  completeChecklistRecordWithPhotos,
  deleteChecklistRecordAndFiles,
  deleteDefectAndFiles,
  deleteLsaItemAndFiles,
  deleteShipAndFiles,
  deleteShipCertificateAndFiles,
  saveShipAttachment,
  saveShipCertificateScan,
  setLsaItemPhoto,
} from './shipFiles'
import { MemoryAttachmentStore } from './store'

let db: SqlJsDatabase
let store: MemoryAttachmentStore
let shipId: string
const png = encodePlaceholderPng({ width: 20, height: 20, lines: ['A'] })
const file = { bytes: png, fileName: 'IMG_serial_LR-1234.png', mime: 'image/png' }

beforeEach(async () => {
  db = await makeTestDb()
  store = new MemoryAttachmentStore()
  shipId = (await seedShip(db)).id
})
afterEach(async () => {
  await db.close()
})

describe('ship record files', () => {
  it('equipment photo: replaced, stored under a generic name, deleted with the item', async () => {
    const { item } = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const first = await setLsaItemPhoto(db, store, item.id, file)
    const second = await setLsaItemPhoto(db, store, item.id, file)
    expect(second.fileName).toBe('photo.png')
    expect((await listLsaItemPhotos(db, item.id)).map((p) => p.id)).toEqual([second.id])
    expect(store.files.has(first.id)).toBe(false)
    expect(await deleteLsaItemAndFiles(db, store, item.id)).toEqual({ deleted: true, attachmentIds: [second.id], failedFiles: [] })
    expect(store.files.size).toBe(0)
    await expect(setLsaItemPhoto(db, store, 'missing', file)).rejects.toBeInstanceOf(NotFoundError)
  })

  it('certificate scans and defect photos are deleted with their records', async () => {
    const cert = await createShipCertificate(db, { shipId, typeKey: 'iopp', expiryDate: '2029-01-01' })
    await saveShipCertificateScan(db, store, { certificateId: cert.id, kind: 'front', ...file })
    const defect = await createDefect(db, { shipId, openedDate: '2026-12-01', description: 'X' })
    await saveShipAttachment(db, store, { ownerTable: 'defect', ownerId: defect.id, kind: 'photo', ...file })
    await expect(saveShipAttachment(db, store, { ownerTable: 'person' as never, ownerId: 'x', kind: 'photo', ...file })).rejects.toBeInstanceOf(ValidationError)
    await expect(saveShipAttachment(db, store, { ownerTable: 'defect', ownerId: defect.id, kind: 'selfie' as never, ...file })).rejects.toBeInstanceOf(ValidationError)
    expect(store.files.size).toBe(2)
    await deleteShipCertificateAndFiles(db, store, cert.id)
    await deleteDefectAndFiles(db, store, defect.id)
    expect(store.files.size).toBe(0)
    expect(await listAllAttachments(db)).toEqual([])
  })

  it('a checklist with line photos is saved in one go; a failure leaves no file or row behind', async () => {
    const [t] = await ensureDefaultChecklistTemplates(db, shipId)
    const lines = await listChecklistTemplateItems(db, t!.id)
    const input = { templateId: t!.id, performedDate: '2026-12-13', performedBy: 'X', items: lines.map((l, i) => ({ templateItemId: l.id, result: i === 1 ? ('defect' as const) : ('ok' as const) })) }
    const saved = await completeChecklistRecordWithPhotos(db, store, input, [{ index: 1, ...file }])
    expect(saved.photos).toHaveLength(1)
    expect(saved.photos[0]).toMatchObject({ ownerTable: 'checklist_record_item', ownerId: saved.items[1]!.id, fileName: 'photo.png' })
    expect(store.files.size).toBe(1)
    await expect(completeChecklistRecordWithPhotos(db, store, input, [{ index: 99, ...file }])).rejects.toBeInstanceOf(ValidationError)
    await expect(completeChecklistRecordWithPhotos(db, store, { ...input, performedBy: '' }, [{ index: 0, ...file }])).rejects.toBeInstanceOf(ValidationError)
    expect(store.files.size).toBe(1)
    expect(await db.query('SELECT COUNT(*) AS n FROM checklist_record')).toEqual([{ n: 1 }])
    expect(await deleteChecklistRecordAndFiles(db, store, saved.record.id)).toMatchObject({ deleted: true, failedFiles: [] })
    expect(store.files.size).toBe(0)
  })

  it('deleting a ship removes every file of its register and leaves no orphans', async () => {
    const other = (await seedShip(db, { name: 'MV Other', imo: null })).id
    const mine = await createLsaItem(db, { shipId, typeKey: 'liferaft' })
    const theirs = await createLsaItem(db, { shipId: other, typeKey: 'liferaft' })
    await setLsaItemPhoto(db, store, mine.item.id, file)
    const kept = await setLsaItemPhoto(db, store, theirs.item.id, file)
    const result = await deleteShipAndFiles(db, store, shipId)
    expect(result.deleted).toBe(true)
    expect([...store.files.keys()]).toEqual([kept.id])
    expect(await findOrphans(db, store)).toEqual({ rowsWithoutOwner: [], filesWithoutRow: [], rowsWithoutFile: [] })
  })
})
