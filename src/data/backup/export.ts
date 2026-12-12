/**
 * Backup export (docs/architecture.md §8): dumps the whitelisted tables in one read
 * transaction, writes data.json + manifest.json (+ attachments/<id>) into a ZIP and
 * optionally encrypts it.
 */
import { type Zippable, strToU8, zipSync } from 'fflate'
import type { Database } from '@/data/db/Database'
import { SAFE_ID_PATTERN } from '@/data/repositories/attachments'
import { type Bytes, toBase64, toBytes } from '@/data/platform/files'
import type { BackupKind } from '@/domain/types'
import { type CryptoOptions, encryptBytes, sha256Hex } from './crypto'
import {
  ATTACHMENTS_PREFIX,
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BACKUP_TABLES,
  type BackupData,
  type BackupRow,
  DATA_ENTRY,
  MANIFEST_ENTRY,
  type Manifest,
  backupFileName,
  manifestSchema,
} from './format'

/** Attachment metadata handed to `readAttachment`. */
export interface AttachmentRef {
  id: string
  fileName: string
  mime: string
}

export interface CreateBackupOptions extends CryptoOptions {
  kind: BackupKind
  /** Encrypts the whole ZIP when a non-empty password is given. */
  password?: string
  appVersion: string
  /** Defaults to the database's `user_version`. */
  schemaVersion?: number
  device: { id: string; name: string }
  /** Returns the stored file for an attachment row, or null when it is missing. */
  readAttachment?: (ref: AttachmentRef) => Promise<Uint8Array | null>
  /** Clock for `createdAt` and the file name (tests). */
  now?: () => Date
}

export interface CreatedBackup {
  bytes: Bytes
  manifest: Manifest
  fileName: string
  encrypted: boolean
  /** Attachment rows whose file could not be read (metadata is still included). */
  missingAttachments: string[]
}

/** JSON-safe cell: BLOBs become `{ "$b64": … }`; everything else is a JSON primitive. */
export function encodeCell(value: unknown): unknown {
  if (ArrayBuffer.isView(value)) return { $b64: toBase64(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)) }
  if (typeof value === 'bigint') return Number(value)
  return value === undefined ? null : value
}

function encodeRow(row: Record<string, unknown>): BackupRow {
  const out: BackupRow = {}
  for (const [column, value] of Object.entries(row)) out[column] = encodeCell(value)
  return out
}

/** Reads every whitelisted table inside one transaction so the snapshot is consistent. */
export async function dumpTables(db: Database): Promise<Record<string, BackupRow[]>> {
  return db.transaction(async (tx) => {
    const tables: Record<string, BackupRow[]> = {}
    for (const table of BACKUP_TABLES) {
      // Table names come from the fixed whitelist; never from input.
      const rows = await tx.query(`SELECT * FROM ${table} ORDER BY rowid`)
      tables[table] = rows.map(encodeRow)
    }
    return tables
  })
}

export async function createBackup(db: Database, options: CreateBackupOptions): Promise<CreatedBackup> {
  const now = options.now?.() ?? new Date()
  const schemaVersion = options.schemaVersion ?? (await db.getUserVersion())
  const tables = await dumpTables(db)
  const data: BackupData = { schemaVersion, tables }
  const dataBytes = strToU8(JSON.stringify(data))

  const files: Zippable = {}
  const missingAttachments: string[] = []
  let attachmentCount = 0
  if (options.readAttachment) {
    for (const row of tables.attachment ?? []) {
      const id = typeof row.id === 'string' ? row.id : ''
      // The id becomes a ZIP path; skip anything that is not path-safe.
      if (!SAFE_ID_PATTERN.test(id)) {
        missingAttachments.push(String(row.id))
        continue
      }
      let file: Uint8Array | null
      try {
        file = await options.readAttachment({ id, fileName: String(row.file_name ?? ''), mime: String(row.mime ?? '') })
      } catch {
        file = null
      }
      if (!file) {
        missingAttachments.push(id)
        continue
      }
      files[`${ATTACHMENTS_PREFIX}${id}`] = [toBytes(file), { level: 0 }]
      attachmentCount += 1
    }
  }

  const counts: Record<string, number> = {}
  for (const table of BACKUP_TABLES) counts[table] = tables[table]?.length ?? 0

  const manifest = manifestSchema.parse({
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: options.appVersion,
    schemaVersion,
    createdAt: now.toISOString(),
    kind: options.kind,
    device: { id: options.device.id, name: options.device.name },
    counts,
    attachments: attachmentCount,
    dataSha256: await sha256Hex(dataBytes),
  } satisfies Manifest)

  files[MANIFEST_ENTRY] = strToU8(JSON.stringify(manifest, null, 2))
  files[DATA_ENTRY] = dataBytes
  const zipped = toBytes(zipSync(files, { level: 6, mtime: now }))

  const encrypted = typeof options.password === 'string' && options.password.length > 0
  const bytes = encrypted ? await encryptBytes(zipped, options.password as string, options) : zipped
  return { bytes, manifest, fileName: backupFileName(now), encrypted, missingAttachments }
}
