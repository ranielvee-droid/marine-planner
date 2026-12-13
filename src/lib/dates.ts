import { addMonthsYmd as addMonthsDomain, diffDaysYmd, parseYmd as parseYmdParts } from '@/domain/ymd'

/**
 * Date helpers. Instants are ISO 8601 UTC strings; calendar dates are `YYYY-MM-DD`.
 * Everything is computed in UTC so results do not depend on the device time zone,
 * which changes every time the ship crosses a zone boundary.
 */

const MS_PER_DAY = 86_400_000
const MS_PER_MINUTE = 60_000
const MAX_ZONE_OFFSET_MINUTES = 14 * 60

export type TimeDisplay = 'utc' | 'zone'

export interface FormatIsoTimeOptions {
  use24h: boolean
  display: TimeDisplay
  /** Ship time offset from UTC in minutes (e.g. +08:00 → 480). Required for `zone`. */
  zoneOffsetMinutes?: number
}

/** One clock helper for the whole app: re-exported from `domain/ids` so lib users need one import. */
export { nowIso } from '@/domain/ids'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Components of a valid `YYYY-MM-DD`, or null (rejects 2026-02-30 and the like).
 * The calendar arithmetic lives in `domain/ymd.ts`; these wrappers keep the lib signatures.
 */
export function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  return parseYmdParts(ymd)
}

export function isYmd(value: unknown): value is string {
  return typeof value === 'string' && parseYmd(value) !== null
}

/**
 * Shapes a typed date into `YYYY-MM-DD` (not yet validated; returns the trimmed text when no form
 * matches). Accepted: `2026-10-01`, the forms a numeric keypad can produce (Android number pads
 * often have no hyphen) `20261001`, `2026 10 01`, `2026.10.01`, `2026/10/01`, and day-first with
 * the four-digit year last, as written on most sea-service papers: `01/10/2026`, `1.10.2026`.
 * A two-digit year is never guessed.
 */
export function normalizeTypedDate(raw: string): string {
  const v = raw.trim()
  const digits = /^(\d{4})(\d{2})(\d{2})$/.exec(v)
  if (digits) return `${digits[1]}-${digits[2]}-${digits[3]}`
  const yearFirst = /^(\d{4})[\s./-]+(\d{1,2})[\s./-]+(\d{1,2})$/.exec(v)
  if (yearFirst) return `${yearFirst[1]}-${yearFirst[2]!.padStart(2, '0')}-${yearFirst[3]!.padStart(2, '0')}`
  const dayFirst = /^(\d{1,2})([./])(\d{1,2})\2(\d{4})$/.exec(v)
  if (dayFirst) return `${dayFirst[4]}-${dayFirst[3]!.padStart(2, '0')}-${dayFirst[1]!.padStart(2, '0')}`
  return v
}

/** A typed date as a valid `YYYY-MM-DD`, or null (blank or not a real date). See `normalizeTypedDate`. */
export function parseTypedDate(raw: string): string | null {
  const v = normalizeTypedDate(raw)
  return isYmd(v) ? v : null
}

/** Midnight UTC of the given calendar date, or null when invalid. */
export function ymdToDate(ymd: string): Date | null {
  const parts = parseYmd(ymd)
  return parts ? new Date(Date.UTC(parts.year, parts.month - 1, parts.day)) : null
}

/** Calendar date of an instant, read in UTC. */
export function dateToYmd(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function toInstant(value: Date | string | number): Date | null {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Today's `YYYY-MM-DD` for a zone offset (default UTC). `now` is injectable for tests. */
export function todayYmd(zoneOffsetMinutes = 0, now: Date | string | number = new Date()): string {
  const instant = toInstant(now) ?? new Date()
  const offset = Number.isFinite(zoneOffsetMinutes) ? zoneOffsetMinutes : 0
  return dateToYmd(new Date(instant.getTime() + offset * MS_PER_MINUTE))
}

/** Adds calendar months, clamping to the last day of the target month (31 Jan + 1 → 28/29 Feb). */
export function addMonthsYmd(ymd: string, months: number): string | null {
  if (!Number.isFinite(months)) return null
  const result = addMonthsDomain(ymd, Math.trunc(months))
  // Stay inside what parseYmd accepts, so the result can always be read back.
  const year = result === null ? NaN : Number(result.slice(0, result.length - 6))
  if (result === null || !Number.isFinite(year) || year < 100 || year > 9999 || !isYmd(result)) return null
  return result
}

/** Calendar days from `a` to `b` (positive when `b` is later), or null when either is invalid. */
export function daysBetweenYmd(a: string, b: string): number | null {
  return diffDaysYmd(b, a)
}

/** `12 Dec 2026`: day first, month abbreviated in the given locale. Empty string when invalid. */
export function formatYmd(ymd: string, locale = 'en'): string {
  const date = ymdToDate(ymd)
  if (!date) return ''
  let month: string
  try {
    month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(date)
  } catch {
    month = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(date)
  }
  return `${String(date.getUTCDate()).padStart(2, '0')} ${month.replace(/\.$/, '')} ${date.getUTCFullYear()}`
}

/** `+08`, `-03:30`, `+00`: compact offset used after a time. */
export function formatZoneOffsetShort(minutes: number): string {
  const total = Number.isFinite(minutes) ? Math.trunc(minutes) : 0
  const sign = total < 0 ? '-' : '+'
  const abs = Math.abs(total)
  const hours = pad2(Math.floor(abs / 60))
  const mins = abs % 60
  return mins === 0 ? `${sign}${hours}` : `${sign}${hours}:${pad2(mins)}`
}

/** `UTC+08:00`, `UTC-03:30`, `UTC+00:00`. */
export function formatZoneOffset(minutes: number): string {
  const total = Number.isFinite(minutes) ? Math.trunc(minutes) : 0
  const sign = total < 0 ? '-' : '+'
  const abs = Math.abs(total)
  return `UTC${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
}

const ZONE_PATTERN = /^(?:UTC|GMT)?\s*([+\-\u2212])\s*(\d{1,2})(?::?(\d{2}))?$/i

/**
 * Parses `UTC+8`, `+08:00`, `-3:30`, `+0530`, `Z`, `UTC`, `GMT-10` to minutes east of UTC.
 * The typographic minus (U+2212, common in copied text) counts as `-`.
 * Returns null for anything else or beyond ±14:00.
 */
export function parseZoneOffset(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  if (/^(Z|UTC|GMT)$/i.test(trimmed)) return 0
  const match = ZONE_PATTERN.exec(trimmed)
  if (!match) return null
  const sign = match[1] === '+' ? 1 : -1
  const hours = Number(match[2])
  const minutes = match[3] === undefined ? 0 : Number(match[3])
  if (minutes > 59) return null
  const total = hours * 60 + minutes
  if (total > MAX_ZONE_OFFSET_MINUTES) return null
  return sign * total
}

/**
 * `14:05 UTC` / `2:05 pm UTC` / `22:05 +08` / `10:05 pm +08`.
 * Zone display shifts the instant by `zoneOffsetMinutes` and appends the short offset.
 * Empty string when the instant is invalid.
 */
export function formatIsoTime(iso: string, options: FormatIsoTimeOptions): string {
  const instant = toInstant(iso)
  if (!instant) return ''
  const offset = options.display === 'zone' && Number.isFinite(options.zoneOffsetMinutes ?? NaN) ? (options.zoneOffsetMinutes as number) : 0
  const shifted = new Date(instant.getTime() + offset * MS_PER_MINUTE)
  const hours = shifted.getUTCHours()
  const minutes = pad2(shifted.getUTCMinutes())

  let time: string
  if (options.use24h) {
    time = `${pad2(hours)}:${minutes}`
  } else {
    const period = hours < 12 ? 'am' : 'pm'
    const hour12 = hours % 12 === 0 ? 12 : hours % 12
    time = `${hour12}:${minutes} ${period}`
  }

  const suffix = options.display === 'zone' ? formatZoneOffsetShort(offset) : 'UTC'
  return `${time} ${suffix}`
}

/** Elapsed whole days between two instants, floored (used for "last backup 3 days ago"). */
export function daysBetweenIso(fromIso: string, toIso: string): number | null {
  const from = toInstant(fromIso)
  const to = toInstant(toIso)
  if (!from || !to) return null
  return Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY)
}
