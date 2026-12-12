/** `backup_log` repository: one row per backup or restore attempt (docs/architecture.md §8). */
import { ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { BACKUP_KINDS, type BackupKind, type BackupLogEntry, type BackupLogRow } from '@/domain/types'
import { type Executor, asIntOrNull, asTextOrNull, boolToInt, clampLimit, intToBool } from './_shared'

export interface BackupLogInput {
  id?: string
  at?: string
  kind: BackupKind
  fileName?: string | null
  sizeBytes?: number | null
  encrypted?: boolean
  ok?: boolean
  message?: string | null
}

export function isBackupKind(value: unknown): value is BackupKind {
  return typeof value === 'string' && (BACKUP_KINDS as readonly string[]).includes(value)
}

export function rowToBackupLogEntry(row: BackupLogRow): BackupLogEntry {
  return {
    id: row.id,
    at: row.at,
    kind: isBackupKind(row.kind) ? row.kind : 'manual',
    fileName: asTextOrNull(row.file_name),
    sizeBytes: asIntOrNull(row.size_bytes),
    encrypted: intToBool(row.encrypted),
    ok: intToBool(row.ok),
    message: asTextOrNull(row.message),
  }
}

const SELECT = 'SELECT id, at, kind, file_name, size_bytes, encrypted, ok, message FROM backup_log'
const ORDER = 'ORDER BY at DESC, rowid DESC'

export async function addBackupLog(db: Executor, input: BackupLogInput): Promise<BackupLogEntry> {
  if (!isBackupKind(input.kind)) throw new ValidationError('Invalid backup log entry', [`kind: expected one of ${BACKUP_KINDS.join(', ')}`])
  const sizeBytes = input.sizeBytes === undefined || input.sizeBytes === null ? null : asIntOrNull(input.sizeBytes)
  if (sizeBytes !== null && sizeBytes < 0) throw new ValidationError('Invalid backup log entry', ['sizeBytes: must not be negative'])
  const entry: BackupLogEntry = {
    id: input.id ?? newId(),
    at: input.at ?? nowIso(),
    kind: input.kind,
    fileName: input.fileName ?? null,
    sizeBytes,
    encrypted: input.encrypted ?? false,
    ok: input.ok ?? true,
    message: input.message ?? null,
  }
  await db.run('INSERT INTO backup_log (id, at, kind, file_name, size_bytes, encrypted, ok, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    entry.id,
    entry.at,
    entry.kind,
    entry.fileName,
    entry.sizeBytes,
    boolToInt(entry.encrypted),
    boolToInt(entry.ok),
    entry.message,
  ])
  return entry
}

export async function listBackupLog(db: Executor, limit = 50, kind?: BackupKind): Promise<BackupLogEntry[]> {
  const n = clampLimit(limit, 50)
  const rows = kind
    ? await db.query<BackupLogRow>(`${SELECT} WHERE kind = ? ${ORDER} LIMIT ?`, [kind, n])
    : await db.query<BackupLogRow>(`${SELECT} ${ORDER} LIMIT ?`, [n])
  return rows.map(rowToBackupLogEntry)
}

/** Newest entry, optionally for one kind and/or only successful ones. */
export async function latestBackupLog(db: Executor, kind?: BackupKind, options: { okOnly?: boolean } = {}): Promise<BackupLogEntry | null> {
  const where: string[] = []
  const params: (string | number)[] = []
  if (kind) {
    where.push('kind = ?')
    params.push(kind)
  }
  if (options.okOnly) where.push('ok = 1')
  const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ${ORDER} LIMIT 1`
  const rows = await db.query<BackupLogRow>(sql, params)
  const row = rows[0]
  return row ? rowToBackupLogEntry(row) : null
}

export async function pruneBackupLog(db: Executor, keep = 200): Promise<number> {
  const result = await db.run('DELETE FROM backup_log WHERE rowid NOT IN (SELECT rowid FROM backup_log ORDER BY at DESC, rowid DESC LIMIT ?)', [
    Math.max(0, Math.trunc(keep)),
  ])
  return result.changes
}

export async function clearBackupLog(db: Executor): Promise<number> {
  const result = await db.run('DELETE FROM backup_log')
  return result.changes
}

export const backupLogRepo = {
  add: addBackupLog,
  list: listBackupLog,
  latest: latestBackupLog,
  prune: pruneBackupLog,
  clear: clearBackupLog,
}
