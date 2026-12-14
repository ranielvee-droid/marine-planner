/**
 * Backup inspection and restore (docs/architecture.md §8).
 *
 * `inspectBackup` reads and verifies a file without touching the database.
 * `restoreBackup` replaces the included tables in ONE transaction by column intersection,
 * then re-runs migrations.
 */
import { strFromU8, unzipSync } from 'fflate'
import type { Database, SqlParam, Transaction } from '@/data/db/Database'
import {
  LATEST_SCHEMA_VERSION,
  SETTING_KEYS_DROPPED_IN_V4,
  SETTING_PREFIX_DROPPED_IN_V4,
  TABLES_DROPPED_IN_V4,
  migrate,
} from '@/data/db/migrations'
import type { TableName } from '@/data/db/tables'
import { SAFE_ID_PATTERN } from '@/data/repositories/attachments'
import { type Bytes, fromBase64 } from '@/data/platform/files'
import { tryParseJson } from '@/domain/json'
import { formatZodIssues } from '@/domain/schemas'
import { type CryptoOptions, decryptBytes, sha256Hex } from './crypto'
import {
  ATTACHMENTS_PREFIX,
  BACKUP_DELETE_ORDER,
  BACKUP_TABLES,
  BackupError,
  type BackupRow,
  DATA_ENTRY,
  MANIFEST_ENTRY,
  type Manifest,
  backupDataSchema,
  detectContainer,
  manifestSchema,
} from './format'

/** Stable problem codes (UI maps them to i18n text). */
export type IntegrityProblem =
  | 'manifest-missing'
  | 'manifest-invalid'
  | 'data-missing'
  | 'data-invalid'
  | 'checksum-mismatch'
  | 'schema-mismatch'
  | 'newer-schema'
  | 'counts-mismatch'
  | 'attachments-mismatch'

export interface BackupPreview {
  personName?: string
  ships: string[]
  counts: Record<string, number>
  createdAt: string
  appVersion: string
  schemaVersion: number
  kind?: string
  deviceName?: string
}

export interface InspectResult {
  /** Null when manifest.json is missing or invalid. */
  manifest: Manifest | null
  /** Null when the manifest cannot be read. */
  preview: BackupPreview | null
  encrypted: boolean
  integrity: {
    ok: boolean
    /** Codes, one per kind of problem. */
    problems: IntegrityProblem[]
    /** English detail lines for logs. */
    details: string[]
  }
}

interface OpenedBackup {
  encrypted: boolean
  manifest: Manifest | null
  tables: Record<string, BackupRow[]> | null
  dataSchemaVersion: number | null
  attachments: Map<string, Uint8Array>
  problems: IntegrityProblem[]
  details: string[]
}

/** Decrypts (when needed) and unzips. Container-level failures throw BackupError. */
async function openContainer(bytes: Uint8Array, password: string | undefined, crypto: CryptoOptions): Promise<{ zip: Record<string, Uint8Array>; encrypted: boolean }> {
  const type = detectContainer(bytes)
  if (type === 'unknown') throw new BackupError('not-a-backup', 'The file is not a Seafarer Assistant backup')
  let zipBytes: Uint8Array = bytes
  if (type === 'encrypted') {
    if (!password) throw new BackupError('password-required', 'This backup is encrypted; a password is required')
    zipBytes = await decryptBytes(bytes, password, crypto)
  }
  try {
    // Decompress only the entries a backup can contain; anything else is never inflated.
    return { zip: unzipSync(zipBytes, { filter: (file) => isBackupEntry(file.name) }), encrypted: type === 'encrypted' }
  } catch (err) {
    throw new BackupError('corrupt', 'The backup file is damaged and cannot be opened', {}, err)
  }
}

function isBackupEntry(name: string): boolean {
  if (name === MANIFEST_ENTRY || name === DATA_ENTRY) return true
  return name.startsWith(ATTACHMENTS_PREFIX) && SAFE_ID_PATTERN.test(name.slice(ATTACHMENTS_PREFIX.length))
}

function parseJsonEntry(entry: Uint8Array): { ok: true; value: unknown } | { ok: false; error: string } {
  let text: string
  try {
    text = strFromU8(entry)
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
  return tryParseJson(text)
}

async function openBackup(bytes: Uint8Array, password: string | undefined, crypto: CryptoOptions): Promise<OpenedBackup> {
  const { zip, encrypted } = await openContainer(bytes, password, crypto)
  const problems = new Set<IntegrityProblem>()
  const details: string[] = []
  const flag = (code: IntegrityProblem, detail: string): void => {
    problems.add(code)
    details.push(detail)
  }

  let manifest: Manifest | null = null
  const manifestEntry = zip[MANIFEST_ENTRY]
  if (!manifestEntry) flag('manifest-missing', `${MANIFEST_ENTRY} is missing`)
  else {
    const parsed = parseJsonEntry(manifestEntry)
    if (!parsed.ok) flag('manifest-invalid', `${MANIFEST_ENTRY}: ${parsed.error}`)
    else {
      const result = manifestSchema.safeParse(parsed.value)
      if (result.success) manifest = result.data
      else flag('manifest-invalid', `${MANIFEST_ENTRY}: ${formatZodIssues(result.error).join('; ')}`)
    }
  }

  let tables: Record<string, BackupRow[]> | null = null
  let dataSchemaVersion: number | null = null
  const dataEntry = zip[DATA_ENTRY]
  if (!dataEntry) flag('data-missing', `${DATA_ENTRY} is missing`)
  else {
    if (manifest) {
      const digest = await sha256Hex(dataEntry)
      if (digest !== manifest.dataSha256) flag('checksum-mismatch', `${DATA_ENTRY} checksum does not match the manifest`)
    }
    const parsed = parseJsonEntry(dataEntry)
    if (!parsed.ok) flag('data-invalid', `${DATA_ENTRY}: ${parsed.error}`)
    else {
      const result = backupDataSchema.safeParse(parsed.value)
      if (!result.success) flag('data-invalid', `${DATA_ENTRY}: ${formatZodIssues(result.error).join('; ')}`)
      else {
        tables = result.data.tables
        dataSchemaVersion = result.data.schemaVersion
      }
    }
  }

  if (manifest) {
    if (manifest.schemaVersion > LATEST_SCHEMA_VERSION) {
      flag('newer-schema', `Backup schema ${manifest.schemaVersion} is newer than this app supports (${LATEST_SCHEMA_VERSION})`)
    }
    if (dataSchemaVersion !== null && dataSchemaVersion !== manifest.schemaVersion) {
      flag('schema-mismatch', `data.json schema ${dataSchemaVersion} differs from manifest schema ${manifest.schemaVersion}`)
    }
    if (tables) {
      for (const table of BACKUP_TABLES) {
        const expected = manifest.counts[table]
        const actual = tables[table]?.length ?? 0
        if (expected !== undefined && expected !== actual) {
          flag('counts-mismatch', `${table}: manifest says ${expected} rows, data has ${actual}`)
        }
      }
    }
  }

  const attachments = new Map<string, Uint8Array>()
  for (const [path, content] of Object.entries(zip)) {
    if (!path.startsWith(ATTACHMENTS_PREFIX)) continue
    const id = path.slice(ATTACHMENTS_PREFIX.length)
    if (SAFE_ID_PATTERN.test(id)) attachments.set(id, content)
  }
  if (manifest && attachments.size !== manifest.attachments) {
    flag('attachments-mismatch', `manifest lists ${manifest.attachments} attachment files, archive has ${attachments.size}`)
  }

  return { encrypted, manifest, tables, dataSchemaVersion, attachments, problems: [...problems], details }
}

// ---------------------------------------------------------------------------------------------
// Retired data (backups made before schema v4)

/** Tables that were dropped by a migration: a backup that still carries them is read without them. */
export const RETIRED_TABLES: readonly string[] = TABLES_DROPPED_IN_V4

/**
 * True for a row of a current table that only removed features used: the attachment rows of a
 * dropped table (photos and scans of the Phase 3 ship register) and its settings and drafts. A
 * backup made by the Phase 3 build (schema v3) restores without them, as migration 4 would leave it.
 */
export function isRetiredRow(table: string, row: BackupRow): boolean {
  if (table === 'attachment') return typeof row.owner_table === 'string' && RETIRED_TABLES.includes(row.owner_table)
  if (table === 'app_setting') {
    const key = row.key
    return typeof key === 'string' && ((SETTING_KEYS_DROPPED_IN_V4 as readonly string[]).includes(key) || key.startsWith(SETTING_PREFIX_DROPPED_IN_V4))
  }
  return false
}

/** The backup's rows for `table` without retired rows (unknown and dropped tables are never read). */
function liveRows(tables: Record<string, BackupRow[]>, table: TableName): BackupRow[] {
  return (tables[table] ?? []).filter((row) => !isRetiredRow(table, row))
}

/**
 * Row counts to show before a restore: the manifest's counts without the dropped tables, and with
 * retired attachment and setting rows left out, so the preview lists what the restore will write.
 */
function previewCounts(manifest: Manifest, tables: Record<string, BackupRow[]> | null): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const [table, count] of Object.entries(manifest.counts)) {
    if (RETIRED_TABLES.includes(table)) continue
    counts[table] = tables && (table === 'attachment' || table === 'app_setting') ? liveRows(tables, table).length : count
  }
  return counts
}

function textOf(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

export interface InspectOptions extends CryptoOptions {
  password?: string
}

/**
 * Reads a backup without touching any database. Throws BackupError only when the container
 * cannot be opened at all ('not-a-backup', 'password-required', 'wrong-password', 'corrupt');
 * every other problem is reported in `integrity`.
 */
export async function inspectBackup(bytes: Uint8Array, password?: string, options: CryptoOptions = {}): Promise<InspectResult> {
  const opened = await openBackup(bytes, password, options)
  const { manifest, tables } = opened
  const preview: BackupPreview | null = manifest
    ? {
        personName: textOf(tables?.person?.[0]?.full_name),
        ships: (tables?.ship ?? []).map((row) => textOf(row.name)).filter((name): name is string => name !== undefined),
        counts: previewCounts(manifest, tables),
        createdAt: manifest.createdAt,
        appVersion: manifest.appVersion,
        schemaVersion: manifest.schemaVersion,
        kind: manifest.kind,
        deviceName: textOf(manifest.device.name),
      }
    : null
  return {
    manifest,
    preview,
    encrypted: opened.encrypted,
    integrity: { ok: opened.problems.length === 0, problems: opened.problems, details: opened.details },
  }
}

// ---------------------------------------------------------------------------------------------
// Restore

interface ColumnInfo {
  name: string
  notnull: boolean
  hasDefault: boolean
  /** INTEGER PRIMARY KEY: SQLite assigns a value when NULL. */
  autoKey: boolean
}

async function tableColumns(tx: Transaction, table: TableName): Promise<ColumnInfo[]> {
  const rows = await tx.query<{ name: string; type: string; notnull: number; dflt_value: unknown; pk: number }>(`PRAGMA table_info(${table})`)
  return rows.map((r) => ({
    name: r.name,
    notnull: Number(r.notnull) === 1,
    hasDefault: r.dflt_value !== null && r.dflt_value !== undefined,
    autoKey: Number(r.pk) === 1 && String(r.type).toUpperCase() === 'INTEGER',
  }))
}

/** Converts a data.json cell back to a SQL parameter; undefined when the value is not storable. */
export function decodeCell(value: unknown): SqlParam | undefined {
  if (value === null || typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const keys = Object.keys(value)
    const b64 = (value as { $b64?: unknown }).$b64
    if (keys.length === 1 && typeof b64 === 'string') {
      try {
        return fromBase64(b64)
      } catch {
        return undefined
      }
    }
  }
  return undefined
}

export interface PreparedInsert {
  sql: string
  params: SqlParam[]
}

/**
 * Builds the INSERT for one backup row against the live columns. Unknown columns are ignored,
 * missing ones take the table default. Throws BackupError('invalid-row') when a NOT NULL
 * column without a default would be NULL, or a value cannot be stored.
 */
export function prepareInsert(table: TableName, columns: readonly ColumnInfo[], row: BackupRow, index: number): PreparedInsert {
  const where = `${table} row ${index + 1}`
  const names: string[] = []
  const params: SqlParam[] = []
  for (const column of columns) {
    const present = Object.prototype.hasOwnProperty.call(row, column.name)
    const raw = present ? row[column.name] : undefined
    if (present) {
      const value = decodeCell(raw)
      if (value === undefined) {
        throw new BackupError('invalid-row', `${where}: column "${column.name}" has a value that cannot be stored`, { table, row: index, column: column.name })
      }
      if (value === null && column.notnull && !column.autoKey) {
        if (column.hasDefault) continue // NULL for a defaulted NOT NULL column: let the default apply.
        throw new BackupError('invalid-row', `${where}: column "${column.name}" is required`, { table, row: index, column: column.name })
      }
      names.push(column.name)
      params.push(value)
    } else if (column.notnull && !column.hasDefault && !column.autoKey) {
      throw new BackupError('invalid-row', `${where}: column "${column.name}" is required`, { table, row: index, column: column.name })
    }
  }
  if (names.length === 0) throw new BackupError('invalid-row', `${where}: no known columns`, { table, row: index })
  return { sql: `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, params }
}

/** Settings that describe this installation, not the user's data (see `RestoreOptions`). */
export const DEVICE_LOCAL_SETTING_KEYS: readonly string[] = ['device', 'security']

export interface RestoreOptions extends CryptoOptions {
  password?: string
  /** Called after the file is verified and before anything is deleted (e.g. a pre-restore backup). */
  beforeReplace?: () => Promise<void>
  /** Writes an attachment file from the backup into the attachment store (after commit). */
  writeAttachment?: (id: string, bytes: Uint8Array) => Promise<void>
  /**
   * `app_setting` keys that belong to this device and never come from a backup (default:
   * `device` and `security` — the PIN, biometrics and database encryption are per device).
   * The local row is kept; when there is none, the backup's row is dropped so defaults apply.
   */
  preserveSettingKeys?: readonly string[]
  /** Receives attachment write failures (the database restore has already committed). */
  onWarning?: (message: string, err: unknown) => void
}

/**
 * Replaces the backup tables with the file's rows. Refuses files with integrity problems
 * (BackupError 'integrity') or a newer schema (BackupError 'newer-schema'). Any failure while
 * replacing rolls the whole transaction back, leaving the database untouched.
 */
export async function restoreBackup(db: Database, bytes: Uint8Array, options: RestoreOptions = {}): Promise<Manifest> {
  const opened = await openBackup(bytes, options.password, options)
  if (opened.problems.includes('newer-schema')) {
    throw new BackupError('newer-schema', opened.details.find((d) => d.startsWith('Backup schema')) ?? 'Backup schema is newer than this app', {
      schemaVersion: opened.manifest?.schemaVersion,
      supported: LATEST_SCHEMA_VERSION,
    })
  }
  if (opened.problems.length > 0 || !opened.manifest || !opened.tables) {
    throw new BackupError('integrity', `Backup failed its integrity check: ${opened.details.join('; ')}`, { problems: opened.problems })
  }
  const { manifest, tables } = opened

  await options.beforeReplace?.()

  const preserve = options.preserveSettingKeys ?? DEVICE_LOCAL_SETTING_KEYS
  try {
    await db.transaction(async (tx) => {
      const columns = new Map<TableName, ColumnInfo[]>()
      for (const table of BACKUP_TABLES) columns.set(table, await tableColumns(tx, table))
      // Prepare every statement first so a bad row fails before anything is deleted.
      const inserts: PreparedInsert[] = []
      for (const table of BACKUP_TABLES) {
        const cols = columns.get(table) ?? []
        // Tables this app no longer has (dropped by a migration) are not in BACKUP_TABLES and are never read.
        liveRows(tables, table).forEach((row, index) => inserts.push(prepareInsert(table, cols, row, index)))
      }
      const kept: { key: string; value_json: string; updated_at: string }[] = []
      for (const key of preserve) {
        kept.push(...(await tx.query<{ key: string; value_json: string; updated_at: string }>('SELECT key, value_json, updated_at FROM app_setting WHERE key = ?', [key])))
      }
      for (const table of BACKUP_DELETE_ORDER) await tx.run(`DELETE FROM ${table}`)
      for (const insert of inserts) await tx.run(insert.sql, insert.params)
      for (const key of preserve) await tx.run('DELETE FROM app_setting WHERE key = ?', [key])
      for (const row of kept) {
        await tx.run('INSERT INTO app_setting (key, value_json, updated_at) VALUES (?, ?, ?)', [row.key, row.value_json, row.updated_at])
      }
    })
  } catch (err) {
    if (err instanceof BackupError) throw err
    const message = err instanceof Error ? err.message : String(err)
    throw new BackupError('restore-failed', `Restore failed and was rolled back: ${message}`, {}, err)
  }

  try {
    await migrate(db)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new BackupError('restore-failed', `The backup was restored but upgrading it to this app version failed: ${message}`, { restored: true }, err)
  }

  if (options.writeAttachment) {
    // Only files that belong to a restored attachment row.
    const ids = new Set(liveRows(tables, 'attachment').map((row) => row.id).filter((id): id is string => typeof id === 'string'))
    for (const [id, content] of opened.attachments) {
      if (!ids.has(id)) continue
      try {
        await options.writeAttachment(id, content)
      } catch (err) {
        options.onWarning?.(`Attachment ${id} could not be written`, err)
      }
    }
  }
  return manifest
}

/** Exposed for the service: unzipped attachment bytes keyed by id (tests and previews). */
export async function readBackupAttachments(bytes: Uint8Array, password?: string, options: CryptoOptions = {}): Promise<Map<string, Bytes>> {
  const opened = await openBackup(bytes, password, options)
  const out = new Map<string, Bytes>()
  for (const [id, content] of opened.attachments) out.set(id, new Uint8Array(content))
  return out
}
