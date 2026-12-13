/**
 * Keeps `attachment` rows and stored files in step.
 *
 * Order of operations (so a crash never leaves a row without its file):
 * - save:   write the file, then insert the row (on failure the file is removed again);
 * - delete: delete the row(s) in a transaction, then the file(s) (a failed file delete leaves
 *           an orphan file, which `cleanupOrphans` removes later).
 */
import type { Database } from '@/data/db/Database'
import { TABLES, isTableName } from '@/data/db/tables'
import { sha256Hex } from '@/data/backup/crypto'
import { type Executor, withTransaction } from '@/data/repositories/_shared'
import { type AttachmentInput, SAFE_ID_PATTERN, addAttachment, getAttachment, listAttachmentsFor } from '@/data/repositories/attachments'
import { deleteCertificate } from '@/data/repositories/certificates'
import { deletePerson } from '@/data/repositories/persons'
import { upsertPersonProfile } from '@/data/repositories/personProfiles'
import type { Bytes } from '@/data/platform/files'
import { newId } from '@/domain/ids'
import type { Attachment, CertificateScanKind } from '@/domain/types'
import type { AttachmentFileStore } from './store'

export interface SaveAttachmentInput extends Omit<AttachmentInput, 'sizeBytes' | 'sha256'> {
  bytes: Uint8Array
}

/**
 * Files written in this session in the last minute. `cleanupOrphans` never removes these: the row of a
 * file just written may not be inserted (or its transaction committed) yet, and without this guard a
 * clean-up running at the same moment would delete a scan the user just saved.
 */
const RECENT_WRITE_MS = 60_000
const recentWrites = new Map<string, number>()

/** Protects a file just written from `cleanupOrphans` for a minute (exported for the ship-record helpers). */
export function markRecentWrite(id: string, now: number = Date.now()): void {
  recentWrites.set(id, now)
  for (const [key, at] of recentWrites) if (now - at > RECENT_WRITE_MS) recentWrites.delete(key)
}

/** True while a file written in this session is younger than a minute (exported for tests). */
export function isRecentWrite(id: string, now: number = Date.now()): boolean {
  const at = recentWrites.get(id)
  return at !== undefined && now - at <= RECENT_WRITE_MS
}

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
}

/**
 * The stored file name of an attachment: `<kind>.<ext>` (`front.jpg`, `pdf.pdf`, `photo.jpg`),
 * never the picked file's own name, which can carry personal data (`passport_P1234567A.pdf`) into
 * the database, backups and share-sheet names. The extension comes from the MIME type, else from
 * the original name, else `bin`.
 */
export function genericAttachmentFileName(kind: string, mime: string | null | undefined, originalName?: string | null): string {
  const base = kind.replace(/[^A-Za-z0-9_-]+/g, '').slice(0, 40) || 'file'
  const fromMime = mime ? EXTENSION_BY_MIME[mime.toLowerCase().split(';')[0]?.trim() ?? ''] : undefined
  const fromName = /\.([A-Za-z0-9]{1,5})$/.exec(originalName ?? '')?.[1]?.toLowerCase()
  return `${base}.${fromMime ?? fromName ?? 'bin'}`
}

/**
 * Writes the file and its metadata (size and SHA-256 computed here). Returns the row. The row's
 * `fileName` is always generic (`genericAttachmentFileName`): the picked name is not kept.
 */
export async function saveAttachmentFile(db: Executor, store: AttachmentFileStore, rawInput: SaveAttachmentInput): Promise<Attachment> {
  const input = { ...rawInput, fileName: genericAttachmentFileName(rawInput.kind, rawInput.mime, rawInput.fileName) }
  const id = input.id ?? newId()
  const sha256 = await sha256Hex(input.bytes)
  markRecentWrite(id)
  await store.write(id, input.bytes)
  try {
    return await addAttachment(db, { ...input, id, sizeBytes: input.bytes.length, sha256 })
  } catch (err) {
    await store.remove(id).catch(() => undefined)
    throw err
  }
}

/** Adds a certificate scan (`kind`: 'front' | 'back' | 'pdf'). Prepare images with `prepareScan` first. */
export async function saveCertificateScan(
  db: Executor,
  store: AttachmentFileStore,
  input: { certificateId: string; kind: CertificateScanKind; bytes: Uint8Array; fileName: string; mime: string },
): Promise<Attachment> {
  return saveAttachmentFile(db, store, { ownerTable: 'certificate', ownerId: input.certificateId, kind: input.kind, bytes: input.bytes, fileName: input.fileName, mime: input.mime })
}

/** The file of an attachment row, or null when the row or the file is missing. */
export async function readAttachmentFile(db: Executor, store: AttachmentFileStore, id: string): Promise<{ attachment: Attachment; bytes: Bytes } | null> {
  const attachment = await getAttachment(db, id)
  if (!attachment) return null
  const bytes = await store.read(id)
  return bytes ? { attachment, bytes } : null
}

/** Verifies a stored file against the row's SHA-256 (false when missing or different). */
export async function verifyAttachmentFile(db: Executor, store: AttachmentFileStore, id: string): Promise<boolean> {
  const found = await readAttachmentFile(db, store, id)
  if (!found) return false
  return found.attachment.sha256 === null || (await sha256Hex(found.bytes)) === found.attachment.sha256
}

async function removeFiles(store: AttachmentFileStore, ids: readonly string[]): Promise<string[]> {
  const failed: string[] = []
  for (const id of ids) {
    // Deliberately removed: no longer protected as a fresh write.
    recentWrites.delete(id)
    try {
      await store.remove(id)
    } catch {
      failed.push(id)
    }
  }
  return failed
}

export interface DeleteFilesResult {
  deleted: boolean
  /** Attachment ids removed. */
  attachmentIds: string[]
  /** Files that could not be deleted (left for `cleanupOrphans`). */
  failedFiles: string[]
}

/** Deletes one attachment row and its file. */
export async function deleteAttachmentFile(db: Executor, store: AttachmentFileStore, id: string): Promise<DeleteFilesResult> {
  const result = await db.run('DELETE FROM attachment WHERE id = ?', [id])
  const failedFiles = await removeFiles(store, [id])
  return { deleted: result.changes > 0, attachmentIds: result.changes > 0 ? [id] : [], failedFiles }
}

/** Replaces an owner's attachment of one kind (e.g. the profile photo or a 'front' scan). */
export async function replaceAttachmentFile(db: Executor, store: AttachmentFileStore, input: SaveAttachmentInput): Promise<Attachment> {
  const previous = (await listAttachmentsFor(db, input.ownerTable, input.ownerId)).filter((a) => a.kind === input.kind)
  const saved = await saveAttachmentFile(db, store, input)
  for (const old of previous) await deleteAttachmentFile(db, store, old.id)
  return saved
}

/** Deletes a certificate, its scans' rows and their files. */
export async function deleteCertificateAndFiles(db: Executor, store: AttachmentFileStore, certificateId: string): Promise<DeleteFilesResult> {
  const result = await deleteCertificate(db, certificateId)
  const failedFiles = await removeFiles(store, result.attachmentIds)
  return { ...result, failedFiles }
}

/** Deletes a person with every record that cascades, and all of their attachment files. */
export async function deletePersonAndFiles(db: Executor, store: AttachmentFileStore, personId: string): Promise<DeleteFilesResult> {
  const { deleted, ids } = await withTransaction(db, async (tx) => {
    const before = new Set((await tx.query<{ id: string }>('SELECT id FROM attachment')).map((r) => r.id))
    const ok = await deletePerson(tx, personId)
    const after = new Set((await tx.query<{ id: string }>('SELECT id FROM attachment')).map((r) => r.id))
    return { deleted: ok, ids: [...before].filter((id) => !after.has(id)) }
  })
  const failedFiles = await removeFiles(store, ids)
  return { deleted, attachmentIds: ids, failedFiles }
}

// ---------------------------------------------------------------------------------------------
// Orphans

export interface OrphanReport {
  /** Rows whose owner row no longer exists. */
  rowsWithoutOwner: string[]
  /** Stored files with no attachment row. */
  filesWithoutRow: string[]
  /** Rows whose file is missing (reported, never deleted: the backup may still have it). */
  rowsWithoutFile: string[]
}

/** Owner tables whose rows have an `id` column (every app table except app_setting and error_log). */
const OWNER_TABLES = TABLES.filter((t) => t !== 'app_setting' && t !== 'error_log' && t !== 'attachment')

export async function findOrphans(db: Executor, store: AttachmentFileStore): Promise<OrphanReport> {
  const rows = await db.query<{ id: string; owner_table: string; owner_id: string }>('SELECT id, owner_table, owner_id FROM attachment')
  const rowsWithoutOwner: string[] = []
  for (const row of rows) {
    // Unknown owner tables (from a newer app version) are left alone.
    if (!isTableName(row.owner_table) || !(OWNER_TABLES as readonly string[]).includes(row.owner_table)) continue
    const found = await db.query(`SELECT 1 AS x FROM ${row.owner_table} WHERE id = ? LIMIT 1`, [row.owner_id])
    if (found.length === 0) rowsWithoutOwner.push(row.id)
  }
  const rowIds = new Set(rows.map((r) => r.id))
  const fileIds = await store.list()
  const fileSet = new Set(fileIds)
  return {
    rowsWithoutOwner,
    filesWithoutRow: fileIds.filter((id) => SAFE_ID_PATTERN.test(id) && !rowIds.has(id) && !isRecentWrite(id)),
    rowsWithoutFile: rows.map((r) => r.id).filter((id) => !fileSet.has(id)),
  }
}

export interface CleanupResult extends OrphanReport {
  removedRows: number
  removedFiles: number
}

/**
 * Removes attachment rows whose owner is gone (and their files) and files that have no row.
 * Run it when nothing is being saved (boot, after a restore): a file written a moment before its
 * row would otherwise look orphaned.
 */
export async function cleanupOrphans(db: Database | Executor, store: AttachmentFileStore): Promise<CleanupResult> {
  const report = await findOrphans(db, store)
  let removedRows = 0
  for (const id of report.rowsWithoutOwner) removedRows += (await db.run('DELETE FROM attachment WHERE id = ?', [id])).changes
  const toRemove = [...report.rowsWithoutOwner, ...report.filesWithoutRow]
  const failed = await removeFiles(store, toRemove)
  return { ...report, removedRows, removedFiles: toRemove.length - failed.length }
}

/** `readAttachment` / `writeAttachment` for `createBackup` / `restoreBackup` and the backup service. */
export function attachmentBackupDeps(store: AttachmentFileStore): {
  readAttachment: (ref: { id: string }) => Promise<Uint8Array | null>
  writeAttachment: (id: string, bytes: Uint8Array) => Promise<void>
} {
  return {
    readAttachment: (ref) => store.read(ref.id),
    writeAttachment: (id, bytes) => store.write(id, bytes),
  }
}

/** Stores a new profile photo (owner 'person', kind 'photo'), replaces the old one and links it in the profile. */
export async function setProfilePhoto(
  db: Executor,
  store: AttachmentFileStore,
  personId: string,
  input: { bytes: Uint8Array; fileName: string; mime: string },
): Promise<Attachment> {
  const saved = await replaceAttachmentFile(db, store, { ownerTable: 'person', ownerId: personId, kind: 'photo', ...input })
  await upsertPersonProfile(db, personId, { photoAttachmentId: saved.id })
  return saved
}

/** Removes the profile photo (row, file and the profile link). */
export async function clearProfilePhoto(db: Executor, store: AttachmentFileStore, personId: string): Promise<void> {
  for (const photo of (await listAttachmentsFor(db, 'person', personId)).filter((a) => a.kind === 'photo')) await deleteAttachmentFile(db, store, photo.id)
  await upsertPersonProfile(db, personId, { photoAttachmentId: null })
}
