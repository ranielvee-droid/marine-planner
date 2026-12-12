/**
 * Backup file format (docs/architecture.md §8).
 *
 * A `.seabak` file is a ZIP (fflate) holding `manifest.json`, `data.json` and
 * `attachments/<id>`; optionally the whole ZIP is encrypted:
 * `"SEABAK1" | salt(16) | iv(12) | AES-256-GCM ciphertext`.
 */
import { z } from 'zod'
import { BACKUP_TABLES as DB_BACKUP_TABLES, type TableName } from '@/data/db/tables'
import { isoDateTimeSchema } from '@/domain/schemas'

export const BACKUP_FORMAT = 'seafarer-assistant-backup'
export const BACKUP_FORMAT_VERSION = 1
export const BACKUP_FILE_PREFIX = 'seafarer-assistant-backup-'
export const BACKUP_EXTENSION = '.seabak'
export const MANIFEST_ENTRY = 'manifest.json'
export const DATA_ENTRY = 'data.json'
export const ATTACHMENTS_PREFIX = 'attachments/'
/** ASCII magic at the start of an encrypted backup. */
export const ENCRYPTED_MAGIC = 'SEABAK1'
export const MIME_TYPE = 'application/octet-stream'

/** Tables carried by a backup, parents first (insertion order). error_log and backup_log stay local. */
export const BACKUP_TABLES: readonly TableName[] = DB_BACKUP_TABLES
/** Children first: the order in which a restore empties the tables. */
export const BACKUP_DELETE_ORDER: readonly TableName[] = [...DB_BACKUP_TABLES].reverse()

export type BackupErrorCode =
  | 'not-a-backup'
  | 'password-required'
  | 'wrong-password'
  | 'corrupt'
  | 'integrity'
  | 'newer-schema'
  | 'invalid-row'
  | 'restore-failed'
  | 'storage'
  | 'invalid-name'

/** Typed failure for backup and restore. UI switches on `code`; `message` is for logs. */
export class BackupError extends Error {
  readonly code: BackupErrorCode
  readonly details: Record<string, unknown>
  readonly cause?: unknown

  constructor(code: BackupErrorCode, message: string, details: Record<string, unknown> = {}, cause?: unknown) {
    super(message)
    this.name = 'BackupError'
    this.code = code
    this.details = details
    this.cause = cause
  }
}

export function isBackupError(err: unknown, code?: BackupErrorCode): err is BackupError {
  return err instanceof BackupError && (code === undefined || err.code === code)
}

const sha256HexSchema = z.string().regex(/^[0-9a-f]{64}$/, 'Expected a lowercase SHA-256 hex digest')

export const manifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.literal(BACKUP_FORMAT_VERSION),
  appVersion: z.string().max(64),
  schemaVersion: z.number().int().min(0),
  createdAt: isoDateTimeSchema,
  /** Why the backup was made ('auto' | 'manual' | 'pre-restore'); optional for older files. */
  kind: z.string().max(32).optional(),
  device: z.object({ id: z.string().max(64), name: z.string().max(100) }),
  counts: z.record(z.string(), z.number().int().min(0)),
  attachments: z.number().int().min(0),
  dataSha256: sha256HexSchema,
})

export type Manifest = z.output<typeof manifestSchema>

/** A row as stored in data.json. BLOB values are `{ "$b64": "<base64>" }`. */
export type BackupRow = Record<string, unknown>

export interface BackupData {
  schemaVersion: number
  tables: Partial<Record<string, BackupRow[]>>
}

export const backupDataSchema = z.object({
  schemaVersion: z.number().int().min(0),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
})

const pad = (n: number, width = 2): string => String(n).padStart(width, '0')

/** `seafarer-assistant-backup-YYYYMMDD-HHmmss.seabak` in UTC. */
export function backupFileName(date: Date | string = new Date()): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) throw new RangeError('backupFileName: invalid date')
  const ymd = `${pad(d.getUTCFullYear(), 4)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`
  const hms = `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`
  return `${BACKUP_FILE_PREFIX}${ymd}-${hms}${BACKUP_EXTENSION}`
}

const FILE_NAME_PATTERN = /^seafarer-assistant-backup-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})(?:-(\d{1,4}))?\.seabak$/

/** True for names produced by `backupFileName` (optionally with a `-N` collision suffix). */
export function isBackupFileName(name: string): boolean {
  return FILE_NAME_PATTERN.test(name)
}

/** The UTC time encoded in a backup file name, as an ISO string; null for other names. */
export function parseBackupFileDate(name: string): string | null {
  const m = FILE_NAME_PATTERN.exec(name)
  if (!m) return null
  const [, y, mo, d, h, mi, s] = m.map(Number) as [number, number, number, number, number, number, number]
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s))
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) return null
  return date.toISOString()
}

/** Appends `-2`, `-3`, … before the extension until the name is not in `taken`. */
export function uniqueBackupFileName(name: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  if (!used.has(name)) return name
  const base = name.endsWith(BACKUP_EXTENSION) ? name.slice(0, -BACKUP_EXTENSION.length) : name
  const ext = name.endsWith(BACKUP_EXTENSION) ? BACKUP_EXTENSION : ''
  for (let i = 2; i < 10_000; i += 1) {
    const candidate = `${base}-${i}${ext}`
    if (!used.has(candidate)) return candidate
  }
  throw new BackupError('invalid-name', `No free file name for ${name}`)
}

/** File names a store accepts: no path syntax, no hidden files. */
const SAFE_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

export function isSafeFileName(name: string): boolean {
  return SAFE_FILE_NAME.test(name) && !name.includes('..')
}

export function assertSafeFileName(name: string): string {
  if (!isSafeFileName(name)) throw new BackupError('invalid-name', `Unsafe backup file name "${name}"`)
  return name
}

/** The `-N` collision suffix of a backup name (1 when there is none, so `-2` sorts after it). */
function collisionIndex(name: string): number {
  const m = FILE_NAME_PATTERN.exec(name)
  return m?.[7] ? Number(m[7]) : 1
}

/**
 * Newest first: by the time in the name, then by the collision suffix numerically
 * (`…-10` is newer than `…-2`, which is newer than the plain name), then by name.
 */
export function compareBackupNamesNewestFirst(a: string, b: string): number {
  const da = parseBackupFileDate(a) ?? ''
  const db = parseBackupFileDate(b) ?? ''
  if (da !== db) return da < db ? 1 : -1
  const ia = collisionIndex(a)
  const ib = collisionIndex(b)
  if (ia !== ib) return ib - ia
  return a < b ? 1 : a > b ? -1 : 0
}

export type ContainerType = 'zip' | 'encrypted' | 'unknown'

const MAGIC_BYTES = Array.from(ENCRYPTED_MAGIC, (c) => c.charCodeAt(0))

/** ZIP files start with "PK"; encrypted backups with ASCII "SEABAK1". */
export function detectContainer(bytes: Uint8Array): ContainerType {
  if (bytes.length >= MAGIC_BYTES.length && MAGIC_BYTES.every((b, i) => bytes[i] === b)) return 'encrypted'
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) return 'zip'
  return 'unknown'
}
