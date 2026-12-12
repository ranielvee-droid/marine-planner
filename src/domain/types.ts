/**
 * Domain types for Seafarer Assistant (docs/architecture.md §4.3, §4.4).
 *
 * Two shapes exist for every stored entity:
 * - the domain object (camelCase, booleans as booleans, JSON columns parsed), which is
 *   what repositories accept and return;
 * - the `*Row` type (snake_case, exactly as stored in SQLite), which is what backups carry
 *   in `data.json` and what the mappers in `src/data/repositories/*` translate.
 *
 * Dates: ISO 8601 UTC strings (`2026-12-12T15:04:05.000Z`); dates-only as `YYYY-MM-DD`.
 */

/** ISO 8601 date-time in UTC, e.g. `2026-12-12T15:04:05.000Z`. */
export type IsoDateTime = string
/** Calendar date as `YYYY-MM-DD`. */
export type Ymd = string

export type Theme = 'day' | 'dark' | 'night' | 'auto'
export const THEMES: readonly Theme[] = ['day', 'dark', 'night', 'auto']

export type Language = 'en' | 'fil'
export const LANGUAGES: readonly Language[] = ['en', 'fil']

export interface Timestamps {
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

// ---------------------------------------------------------------------------
// person
// ---------------------------------------------------------------------------

export interface Person extends Timestamps {
  id: string
  fullName: string
  /** Free text, e.g. "Third Officer". */
  rank: string
}

export interface PersonRow {
  id: string
  full_name: string
  rank: string
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// ship
// ---------------------------------------------------------------------------

export interface Ship extends Timestamps {
  id: string
  name: string
  imo: string | null
  callSign: string | null
  flag: string | null
  shipType: string | null
  mmsi: string | null
}

export interface ShipRow {
  id: string
  name: string
  imo: string | null
  call_sign: string | null
  flag: string | null
  ship_type: string | null
  mmsi: string | null
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// ship_assignment (one contract)
// ---------------------------------------------------------------------------

export interface ShipAssignment extends Timestamps {
  id: string
  personId: string
  shipId: string
  rank: string
  signOnDate: Ymd | null
  contractMonths: number | null
  /** Derived from signOnDate + contractMonths unless set by hand. */
  plannedSignOffDate: Ymd | null
  /** Actual sign-off date. */
  signOffDate: Ymd | null
  isCurrent: boolean
  notes: string | null
}

export interface ShipAssignmentRow {
  id: string
  person_id: string
  ship_id: string
  rank: string
  sign_on_date: string | null
  contract_months: number | null
  planned_sign_off_date: string | null
  sign_off_date: string | null
  is_current: number
  notes: string | null
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// watch_schedule
// ---------------------------------------------------------------------------

export type WatchPattern = '4-8' | '8-12' | '12-4' | 'custom' | 'none'
export const WATCH_PATTERNS: readonly WatchPattern[] = ['4-8', '8-12', '12-4', 'custom', 'none']

/** A watch block in minutes from midnight; `endMin` is exclusive and at most 1440. */
export interface WatchBlock {
  startMin: number
  endMin: number
}

export interface WatchSchedule extends Timestamps {
  id: string
  assignmentId: string
  pattern: WatchPattern
  blocks: WatchBlock[]
}

export interface WatchScheduleRow {
  id: string
  assignment_id: string
  pattern: string
  blocks_json: string
  created_at: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// app_setting
// ---------------------------------------------------------------------------

export interface AppSetting {
  key: string
  valueJson: string
  updatedAt: IsoDateTime
}

export interface AppSettingRow {
  key: string
  value_json: string
  updated_at: string
}

// ---------------------------------------------------------------------------
// error_log
// ---------------------------------------------------------------------------

export type ErrorLevel = 'error' | 'warn' | 'info'
export const ERROR_LEVELS: readonly ErrorLevel[] = ['error', 'warn', 'info']

export interface ErrorLogEntry {
  id: number
  at: IsoDateTime
  level: ErrorLevel
  source: string | null
  message: string
  stack: string | null
  context: Record<string, unknown> | null
}

export interface ErrorLogRow {
  id: number
  at: string
  level: string
  source: string | null
  message: string
  stack: string | null
  context_json: string | null
}

// ---------------------------------------------------------------------------
// backup_log
// ---------------------------------------------------------------------------

export type BackupKind = 'auto' | 'manual' | 'pre-restore' | 'restore'
export const BACKUP_KINDS: readonly BackupKind[] = ['auto', 'manual', 'pre-restore', 'restore']

export interface BackupLogEntry {
  id: string
  at: IsoDateTime
  kind: BackupKind
  fileName: string | null
  sizeBytes: number | null
  encrypted: boolean
  ok: boolean
  message: string | null
}

export interface BackupLogRow {
  id: string
  at: string
  kind: string
  file_name: string | null
  size_bytes: number | null
  encrypted: number
  ok: number
  message: string | null
}

// ---------------------------------------------------------------------------
// attachment (files live outside the database; this is metadata only)
// ---------------------------------------------------------------------------

export interface Attachment {
  id: string
  /** Table of the owning row, e.g. `ship`. */
  ownerTable: string
  ownerId: string
  /** Free classification, e.g. `document`, `photo`. */
  kind: string
  fileName: string
  mime: string
  sizeBytes: number | null
  sha256: string | null
  createdAt: IsoDateTime
}

export interface AttachmentRow {
  id: string
  owner_table: string
  owner_id: string
  kind: string
  file_name: string
  mime: string
  size_bytes: number | null
  sha256: string | null
  created_at: string
}
