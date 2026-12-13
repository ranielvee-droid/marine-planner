/**
 * Files of the ship's register (Phase 3): equipment photos, checklist-line and defect photos,
 * ship certificate scans. Rows live in `attachment` with owner_table 'lsa_item' |
 * 'checklist_record_item' | 'defect' | 'ship_certificate'. Same rules as `./service.ts`: file
 * first, row second when saving; rows (in a transaction) first, files second when deleting.
 */
import { sha256Hex } from '@/data/backup/crypto'
import type { Executor } from '@/data/repositories/_shared'
import { withTransaction } from '@/data/repositories/_shared'
import { addAttachment } from '@/data/repositories/attachments'
import { type ChecklistRecordInput, type ChecklistRecordWithItems, completeChecklistRecord, deleteChecklistRecord } from '@/data/repositories/checklists'
import { deleteDefect } from '@/data/repositories/defects'
import { deleteLsaItem } from '@/data/repositories/lsaItems'
import { deleteShipCertificate } from '@/data/repositories/shipCertificates'
import { deleteShip } from '@/data/repositories/ships'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId } from '@/domain/ids'
import { type Attachment, SHIP_ATTACHMENT_KINDS, SHIP_ATTACHMENT_OWNERS, type ShipAttachmentKind, type ShipAttachmentOwner } from '@/domain/types'
import { type DeleteFilesResult, genericAttachmentFileName, markRecentWrite, replaceAttachmentFile, saveAttachmentFile } from './service'
import type { AttachmentFileStore } from './store'

export interface ShipFileInput {
  bytes: Uint8Array
  /** The picked name; only its extension may be used (stored names are generic). */
  fileName: string
  mime: string
}

async function removeAll(store: AttachmentFileStore, ids: readonly string[]): Promise<string[]> {
  const failed: string[] = []
  for (const id of ids) {
    try {
      await store.remove(id)
    } catch {
      failed.push(id)
    }
  }
  return failed
}

async function requireOwner(db: Executor, ownerTable: ShipAttachmentOwner, ownerId: string): Promise<void> {
  if (!(SHIP_ATTACHMENT_OWNERS as readonly string[]).includes(ownerTable)) throw new ValidationError('Invalid attachment owner', [`ownerTable: ${String(ownerTable)}`])
  const rows = await db.query(`SELECT 1 AS x FROM ${ownerTable} WHERE id = ?`, [ownerId])
  if (rows.length === 0) throw new NotFoundError(ownerTable, ownerId)
}

/**
 * Adds a photo or scan to a ship record (prepare images with `prepareScan` first). `kind` is
 * 'photo' for equipment, checklist lines and defects; 'front' | 'back' | 'pdf' for certificates.
 * Throws `NotFoundError` when the owner row does not exist.
 */
export async function saveShipAttachment(
  db: Executor,
  store: AttachmentFileStore,
  input: ShipFileInput & { ownerTable: ShipAttachmentOwner; ownerId: string; kind: ShipAttachmentKind },
): Promise<Attachment> {
  if (!(SHIP_ATTACHMENT_KINDS as readonly string[]).includes(input.kind)) throw new ValidationError('Invalid attachment kind', [`kind: ${String(input.kind)}`])
  await requireOwner(db, input.ownerTable, input.ownerId)
  return saveAttachmentFile(db, store, { ownerTable: input.ownerTable, ownerId: input.ownerId, kind: input.kind, bytes: input.bytes, fileName: input.fileName, mime: input.mime })
}

/** Sets the item's photo, replacing the previous one. */
export async function setLsaItemPhoto(db: Executor, store: AttachmentFileStore, itemId: string, file: ShipFileInput): Promise<Attachment> {
  await requireOwner(db, 'lsa_item', itemId)
  return replaceAttachmentFile(db, store, { ownerTable: 'lsa_item', ownerId: itemId, kind: 'photo', ...file })
}

/** Adds a ship certificate scan ('front' | 'back' | 'pdf'). */
export async function saveShipCertificateScan(
  db: Executor,
  store: AttachmentFileStore,
  input: ShipFileInput & { certificateId: string; kind: 'front' | 'back' | 'pdf' },
): Promise<Attachment> {
  return saveShipAttachment(db, store, { ownerTable: 'ship_certificate', ownerId: input.certificateId, kind: input.kind, bytes: input.bytes, fileName: input.fileName, mime: input.mime })
}

/** Deletes an LSA/FFA item, its dues, log and photo files. Defects about it stay. */
export async function deleteLsaItemAndFiles(db: Executor, store: AttachmentFileStore, itemId: string): Promise<DeleteFilesResult> {
  const result = await deleteLsaItem(db, itemId)
  return { ...result, failedFiles: await removeAll(store, result.attachmentIds) }
}

export async function deleteShipCertificateAndFiles(db: Executor, store: AttachmentFileStore, certificateId: string): Promise<DeleteFilesResult> {
  const result = await deleteShipCertificate(db, certificateId)
  return { ...result, failedFiles: await removeAll(store, result.attachmentIds) }
}

/** Deletes a checklist record, its lines and their photo files. Its defects stay. */
export async function deleteChecklistRecordAndFiles(db: Executor, store: AttachmentFileStore, recordId: string): Promise<DeleteFilesResult> {
  const result = await deleteChecklistRecord(db, recordId)
  return { ...result, failedFiles: await removeAll(store, result.attachmentIds) }
}

export async function deleteDefectAndFiles(db: Executor, store: AttachmentFileStore, defectId: string): Promise<DeleteFilesResult> {
  const result = await deleteDefect(db, defectId)
  return { ...result, failedFiles: await removeAll(store, result.attachmentIds) }
}

/** Deletes a ship with everything that cascades (contracts, the register) and every file they own. */
export async function deleteShipAndFiles(db: Executor, store: AttachmentFileStore, shipId: string): Promise<DeleteFilesResult> {
  const { deleted, ids } = await withTransaction(db, async (tx) => {
    const before = new Set((await tx.query<{ id: string }>('SELECT id FROM attachment')).map((r) => r.id))
    const ok = await deleteShip(tx, shipId)
    const after = new Set((await tx.query<{ id: string }>('SELECT id FROM attachment')).map((r) => r.id))
    return { deleted: ok, ids: [...before].filter((id) => !after.has(id)) }
  })
  return { deleted, attachmentIds: ids, failedFiles: await removeAll(store, ids) }
}

export interface ChecklistLinePhoto extends ShipFileInput {
  /** Index of the line in `input.items`. */
  index: number
}

export interface CompletedWithPhotos extends ChecklistRecordWithItems {
  photos: Attachment[]
}

/**
 * Saves a completed checklist together with photos of its lines. The photo files are written
 * first; then one transaction writes the record, its lines, its defects and the photo rows. If
 * that fails, the files are removed again and nothing is saved.
 */
export async function completeChecklistRecordWithPhotos(
  db: Executor,
  store: AttachmentFileStore,
  input: ChecklistRecordInput,
  photos: readonly ChecklistLinePhoto[],
): Promise<CompletedWithPhotos> {
  const count = Array.isArray(input.items) ? input.items.length : 0
  const bad = photos.filter((p) => !Number.isInteger(p.index) || p.index < 0 || p.index >= count).map((p) => `photos: no line ${String(p.index)}`)
  if (bad.length) throw new ValidationError('Invalid checklist photos', bad)
  const written: Array<{ id: string; photo: ChecklistLinePhoto; sha256: string }> = []
  try {
    for (const photo of photos) {
      const id = newId()
      const sha256 = await sha256Hex(photo.bytes)
      markRecentWrite(id)
      await store.write(id, photo.bytes)
      written.push({ id, photo, sha256 })
    }
    return await withTransaction(db, async (tx) => {
      const saved = await completeChecklistRecord(tx, input)
      const rows: Attachment[] = []
      for (const { id, photo, sha256 } of written) {
        const line = saved.items[photo.index]
        if (!line) throw new ValidationError('Invalid checklist photos', [`photos: no line ${photo.index}`])
        rows.push(
          await addAttachment(tx, {
            id,
            ownerTable: 'checklist_record_item',
            ownerId: line.id,
            kind: 'photo',
            fileName: genericAttachmentFileName('photo', photo.mime, photo.fileName),
            mime: photo.mime,
            sizeBytes: photo.bytes.length,
            sha256,
          }),
        )
      }
      return { ...saved, photos: rows }
    })
  } catch (err) {
    await removeAll(
      store,
      written.map((w) => w.id),
    )
    throw err
  }
}
