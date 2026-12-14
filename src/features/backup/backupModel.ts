/**
 * Pure decisions for the Backup screen: how fresh the newest backup is, where files live,
 * how sizes and times print, and how strong an optional backup password looks.
 */
import { BACKUP_TABLES } from '@/data/db/tables'
import type { StatusKind } from '@/design/components'
import type { Settings } from '@/domain/settings'
import type { Platform } from '@/data/platform/capacitor'
import { formatIsoTime, formatYmd } from '@/lib/dates'
import { formatNumeral } from '@/lib/format'

const MS_PER_DAY = 86_400_000
const MS_PER_MINUTE = 60_000

/** A backup younger than this many days is "up to date" (the automatic backup runs daily). */
export const BACKUP_OK_DAYS = 2
/** From this age on, the newest backup is overdue. */
export const BACKUP_OVERDUE_DAYS = 7

export type BackupFreshness = 'ok' | 'due' | 'overdue' | 'none'

export interface BackupStatus {
  freshness: BackupFreshness
  /** Chip kind: never colour alone, StatusChip adds icon + word. */
  kind: StatusKind
  /** Whole days since the newest backup (0 = within the last 24 h); null when there is none. */
  daysAgo: number | null
  /** i18n key (backup namespace) of the chip word. */
  labelKey: string
}

/**
 * Freshness of the newest backup: OK under 2 days, Due until 7 days, Overdue from 7 days or when
 * there is no backup at all. A timestamp in the future (clock set back) counts as today.
 */
export function deriveBackupStatus(lastAt: string | null | undefined, nowIso: string): BackupStatus {
  const last = lastAt ? Date.parse(lastAt) : Number.NaN
  const now = Date.parse(nowIso)
  if (!Number.isFinite(last) || !Number.isFinite(now)) {
    return { freshness: 'none', kind: 'overdue', daysAgo: null, labelKey: 'status.chip.none' }
  }
  const daysAgo = Math.max(0, Math.floor((now - last) / MS_PER_DAY))
  if (daysAgo < BACKUP_OK_DAYS) return { freshness: 'ok', kind: 'ok', daysAgo, labelKey: 'status.chip.ok' }
  if (daysAgo < BACKUP_OVERDUE_DAYS) return { freshness: 'due', kind: 'due', daysAgo, labelKey: 'status.chip.due' }
  return { freshness: 'overdue', kind: 'overdue', daysAgo, labelKey: 'status.chip.overdue' }
}

/** The newest `createdAt` of a list of stored backups (any order), or null. */
export function newestBackupAt(items: readonly { createdAt: string }[]): string | null {
  let best: string | null = null
  let bestMs = Number.NEGATIVE_INFINITY
  for (const item of items) {
    const ms = Date.parse(item.createdAt)
    if (Number.isFinite(ms) && ms > bestMs) {
      bestMs = ms
      best = item.createdAt
    }
  }
  return best
}

/** i18n key of the storage location sentence for the platform. */
export function storageLocationKey(p: Platform): string {
  return p === 'web' ? 'status.location.web' : 'status.location.android'
}

/** `512 B`, `12.4 kB`, `3.1 MB` (1 kB = 1024 B). Unknown or negative sizes give an empty string. */
export function formatSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return ''
  if (bytes < 1024) return `${formatNumeral(bytes)} B`
  if (bytes < 1024 * 1024) return `${formatNumeral(bytes / 1024, 1)} kB`
  return `${formatNumeral(bytes / (1024 * 1024), 1)} MB`
}

/** The `time` setting fields the date-time printers need. */
export type TimePrefs = Pick<Settings['time'], 'display' | 'zoneOffsetMinutes' | 'use24h'>

/**
 * `13 Dec 2026, 10:15 UTC` (or ship time with its offset). The date follows the same zone as the
 * time, so a backup made at 23:30 UTC shows the next day in UTC+08. Empty for invalid input.
 */
export function formatDateTime(iso: string, time: TimePrefs, language = 'en'): string {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  const offset = time.display === 'zone' ? time.zoneOffsetMinutes : 0
  const shifted = new Date(ms + offset * MS_PER_MINUTE)
  const ymd = shifted.toISOString().slice(0, 10)
  return `${formatYmd(ymd, language)}, ${formatIsoTime(iso, time)}`
}

export type PasswordStrength = 'empty' | 'weak' | 'fair' | 'strong'

/**
 * Advice only (the password is optional): length carries most of the weight, mixing letter cases,
 * digits and symbols adds some. 12+ characters with three kinds, or 16+ with two, is strong.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length === 0) return 'empty'
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length
  const unique = new Set(password).size
  if (password.length < 8 || unique < 4) return 'weak'
  if ((password.length >= 12 && kinds >= 3) || (password.length >= 16 && kinds >= 2)) return 'strong'
  return 'fair'
}

/** Validation for the optional password pair. Null when fine (including no password). */
export function passwordProblem(password: string, confirm: string): 'mismatch' | 'tooShort' | null {
  if (password.length === 0 && confirm.length === 0) return null
  if (password.length > 0 && password.length < 6) return 'tooShort'
  if (password !== confirm) return 'mismatch'
  return null
}

/**
 * Reminder choices. "Off" is stored as 0. Older installs stored "off" as 365 (the schema maximum,
 * before 0 was allowed), so 365 still reads as off.
 */
export const REMINDER_OFF_DAYS = 0
const LEGACY_REMINDER_OFF_DAYS = 365
export const REMINDER_CHOICES = [3, 7, 14] as const
export const KEEP_CHOICES = [3, 7, 14] as const

export function reminderChoice(days: number): 'off' | `${number}` {
  return days <= REMINDER_OFF_DAYS || days >= LEGACY_REMINDER_OFF_DAYS ? 'off' : `${days}`
}

export function reminderDaysFromChoice(choice: string): number {
  if (choice === 'off') return REMINDER_OFF_DAYS
  const n = Number(choice)
  return Number.isInteger(n) && n >= 1 && n < LEGACY_REMINDER_OFF_DAYS ? n : 7
}

/** Known tables first, in a fixed order; anything else after them, alphabetically. */
/** Tables in the order a backup carries them (people and ships first); unknown names go last. */
const TABLE_ORDER: readonly string[] = BACKUP_TABLES

export function orderedCounts(counts: Record<string, number>): [string, number][] {
  return Object.entries(counts).sort(([a], [b]) => {
    const ia = TABLE_ORDER.indexOf(a)
    const ib = TABLE_ORDER.indexOf(b)
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    return a.localeCompare(b)
  })
}
