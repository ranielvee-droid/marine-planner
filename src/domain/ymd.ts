/**
 * Pure calendar-date helpers for `YYYY-MM-DD` strings.
 * All arithmetic is done on UTC day numbers, so daylight-saving changes and the device
 * time zone can never shift a date. Functions return `null` for invalid input instead of
 * throwing: stored data may be stale or hand-edited, and the UI must never crash on it.
 */
import type { Ymd } from './types'

export const YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export interface YmdParts {
  year: number
  month: number
  day: number
}

const MS_PER_DAY = 86_400_000

export function daysInMonth(year: number, month: number): number {
  // Day 0 of the next month is the last day of this month.
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function parseYmd(value: unknown): YmdParts | null {
  if (typeof value !== 'string') return null
  const m = YMD_PATTERN.exec(value)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12) return null
  if (day < 1 || day > daysInMonth(year, month)) return null
  return { year, month, day }
}

export function isValidYmd(value: unknown): value is Ymd {
  return parseYmd(value) !== null
}

export function formatYmd(parts: YmdParts): Ymd {
  const y = String(parts.year).padStart(4, '0')
  const m = String(parts.month).padStart(2, '0')
  const d = String(parts.day).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Calendar date of a `Date`, in the device's local zone (the clock the officer reads) or UTC. */
export function ymdFromDate(date: Date, zone: 'local' | 'utc' = 'local'): Ymd {
  if (zone === 'utc') {
    return formatYmd({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() })
  }
  return formatYmd({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() })
}

export function todayYmd(now: Date = new Date(), zone: 'local' | 'utc' = 'local'): Ymd {
  return ymdFromDate(now, zone)
}

/** Milliseconds since the epoch at 00:00 UTC of the date, or `null` if invalid. */
export function ymdToUtcMs(value: string): number | null {
  const p = parseYmd(value)
  return p ? Date.UTC(p.year, p.month - 1, p.day) : null
}

export function addDaysYmd(value: string, days: number): Ymd | null {
  const ms = ymdToUtcMs(value)
  if (ms === null || !Number.isInteger(days)) return null
  return ymdFromDate(new Date(ms + days * MS_PER_DAY), 'utc')
}

/**
 * Adds calendar months, clamping to the last day of the target month
 * (2026-01-31 + 1 month → 2026-02-28), the same rule most contract paperwork uses.
 */
export function addMonthsYmd(value: string, months: number): Ymd | null {
  const p = parseYmd(value)
  if (!p || !Number.isInteger(months)) return null
  const total = p.year * 12 + (p.month - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12 + 12) % 12 + 1
  const day = Math.min(p.day, daysInMonth(year, month))
  return formatYmd({ year, month, day })
}

/** Whole days from `b` to `a` (a − b), or `null` if either date is invalid. */
export function diffDaysYmd(a: string, b: string): number | null {
  const ma = ymdToUtcMs(a)
  const mb = ymdToUtcMs(b)
  if (ma === null || mb === null) return null
  return Math.round((ma - mb) / MS_PER_DAY)
}

/** Lexicographic comparison is chronological for valid `YYYY-MM-DD` strings. */
export function compareYmd(a: Ymd, b: Ymd): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0
}
