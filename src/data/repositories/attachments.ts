/** `attachment` repository: metadata for files that live outside the database. */
import { isIdentifier } from '@/data/db/tables'
import { ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import type { Attachment, AttachmentRow } from '@/domain/types'
import { type Executor, asIntOrNull, asText, asTextOrNull } from './_shared'

export interface AttachmentInput {
  id?: string
  ownerTable: string
  ownerId: string
  kind: string
  fileName: string
  mime?: string
  sizeBytes?: number | null
  sha256?: string | null
}

export const DEFAULT_MIME = 'application/octet-stream'
const SHA256_PATTERN = /^[0-9a-f]{64}$/i
/** Ids that are safe as file names: no dots, slashes or other path syntax. */
export const SAFE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export function rowToAttachment(row: AttachmentRow): Attachment {
  return {
    id: row.id,
    ownerTable: row.owner_table,
    ownerId: row.owner_id,
    kind: asText(row.kind),
    fileName: asText(row.file_name),
    mime: asText(row.mime, DEFAULT_MIME),
    sizeBytes: asIntOrNull(row.size_bytes),
    sha256: asTextOrNull(row.sha256),
    createdAt: row.created_at,
  }
}

export function attachmentToRow(a: Attachment): AttachmentRow {
  return {
    id: a.id,
    owner_table: a.ownerTable,
    owner_id: a.ownerId,
    kind: a.kind,
    file_name: a.fileName,
    mime: a.mime,
    size_bytes: a.sizeBytes,
    sha256: a.sha256,
    created_at: a.createdAt,
  }
}

function validateInput(input: AttachmentInput): Attachment {
  const issues: string[] = []
  // The id names the stored file (`attachments/<id>`), so it must be path-safe.
  if (input.id !== undefined && !SAFE_ID_PATTERN.test(input.id)) issues.push('id: 1–64 letters, digits, "-" or "_"')
  if (!isIdentifier(input.ownerTable)) issues.push('ownerTable: must be a table name')
  if (typeof input.ownerId !== 'string' || input.ownerId.length === 0) issues.push('ownerId: required')
  if (typeof input.kind !== 'string' || input.kind.length === 0 || input.kind.length > 50) issues.push('kind: 1–50 characters')
  if (typeof input.fileName !== 'string' || input.fileName.length === 0 || input.fileName.length > 255) issues.push('fileName: 1–255 characters')
  const sizeBytes = input.sizeBytes === undefined || input.sizeBytes === null ? null : asIntOrNull(input.sizeBytes)
  if (sizeBytes !== null && sizeBytes < 0) issues.push('sizeBytes: must not be negative')
  const sha256 = input.sha256 ? input.sha256.toLowerCase() : null
  if (sha256 !== null && !SHA256_PATTERN.test(sha256)) issues.push('sha256: expected 64 hex characters')
  if (issues.length) throw new ValidationError('Invalid attachment', issues)
  return {
    id: input.id ?? newId(),
    ownerTable: input.ownerTable,
    ownerId: input.ownerId,
    kind: input.kind,
    fileName: input.fileName,
    mime: input.mime && input.mime.length > 0 ? input.mime.slice(0, 100) : DEFAULT_MIME,
    sizeBytes,
    sha256,
    createdAt: nowIso(),
  }
}

const SELECT = 'SELECT id, owner_table, owner_id, kind, file_name, mime, size_bytes, sha256, created_at FROM attachment'

export async function addAttachment(db: Executor, input: AttachmentInput): Promise<Attachment> {
  const attachment = validateInput(input)
  await db.run(
    'INSERT INTO attachment (id, owner_table, owner_id, kind, file_name, mime, size_bytes, sha256, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      attachment.id,
      attachment.ownerTable,
      attachment.ownerId,
      attachment.kind,
      attachment.fileName,
      attachment.mime,
      attachment.sizeBytes,
      attachment.sha256,
      attachment.createdAt,
    ],
  )
  return attachment
}

export async function getAttachment(db: Executor, id: string): Promise<Attachment | null> {
  const rows = await db.query<AttachmentRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToAttachment(row) : null
}

export async function listAttachmentsFor(db: Executor, ownerTable: string, ownerId: string): Promise<Attachment[]> {
  const rows = await db.query<AttachmentRow>(`${SELECT} WHERE owner_table = ? AND owner_id = ? ORDER BY created_at ASC, rowid ASC`, [ownerTable, ownerId])
  return rows.map(rowToAttachment)
}

/** Every attachment (the backup export walks this list). */
export async function listAllAttachments(db: Executor): Promise<Attachment[]> {
  const rows = await db.query<AttachmentRow>(`${SELECT} ORDER BY created_at ASC, rowid ASC`)
  return rows.map(rowToAttachment)
}

export async function removeAttachment(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM attachment WHERE id = ?', [id])
  return result.changes > 0
}

export async function removeAttachmentsFor(db: Executor, ownerTable: string, ownerId: string): Promise<number> {
  const result = await db.run('DELETE FROM attachment WHERE owner_table = ? AND owner_id = ?', [ownerTable, ownerId])
  return result.changes
}

export const attachmentsRepo = {
  add: addAttachment,
  get: getAttachment,
  listFor: listAttachmentsFor,
  listAll: listAllAttachments,
  remove: removeAttachment,
  removeFor: removeAttachmentsFor,
}
