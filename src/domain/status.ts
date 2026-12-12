/**
 * Status language (docs/architecture.md §5).
 *
 * Every UI status uses one of five kinds. For anything with an expiry date:
 * - `ok`       beyond the largest alert window
 * - `due`      inside an alert window, including the expiry day itself (daysLeft 0)
 * - `overdue`  the day after expiry and later (daysLeft < 0)
 * - `neutral`  no expiry date (or an unreadable one)
 * `info` is for statuses that carry no urgency (e.g. "not applicable").
 */
import { addMonthsYmd, compareYmd, diffDaysYmd, isValidYmd } from './ymd'

export type StatusKind = 'ok' | 'due' | 'overdue' | 'info' | 'neutral'
export const STATUS_KINDS: readonly StatusKind[] = ['ok', 'due', 'overdue', 'info', 'neutral']

export interface ExpiryWindows {
  /** Months before expiry at which the item becomes `due`, e.g. [6, 3, 1]. */
  monthsBefore: number[]
}

export interface ExpiryStatus {
  kind: StatusKind
  /** Calendar days from `today` to the expiry (negative once expired); `null` when neutral. */
  daysLeft: number | null
  /** The tightest alert window already entered (e.g. 1 for "inside the 1-month window"), else `null`. */
  windowMonths: number | null
}

/**
 * Whole calendar days from `today` until `ymd` (negative when `ymd` is in the past).
 * Throws on malformed input; use `expiryStatus` for data that may be dirty.
 */
export function daysUntil(ymd: string, today: string): number {
  const diff = diffDaysYmd(ymd, today)
  if (diff === null) throw new RangeError(`daysUntil: invalid date (${ymd}, ${today})`)
  return diff
}

/** Positive, integer, unique window sizes sorted ascending (tightest first). */
export function normalizeWindows(monthsBefore: readonly number[] | undefined): number[] {
  if (!Array.isArray(monthsBefore)) return []
  const clean = monthsBefore.filter((m) => Number.isInteger(m) && m > 0)
  return Array.from(new Set(clean)).sort((a, b) => a - b)
}

/** The smallest window whose start date is on or before `today`, or `null`. */
export function activeWindow(expires: string, today: string, monthsBefore: readonly number[]): number | null {
  for (const months of normalizeWindows(monthsBefore)) {
    const windowStart = addMonthsYmd(expires, -months)
    if (windowStart !== null && compareYmd(today, windowStart) >= 0) return months
  }
  return null
}

export function expiryStatus(expires: string | null | undefined, today: string, windows: ExpiryWindows): ExpiryStatus {
  if (expires === null || expires === undefined || expires === '') {
    return { kind: 'neutral', daysLeft: null, windowMonths: null }
  }
  if (!isValidYmd(expires) || !isValidYmd(today)) {
    // Unreadable data is shown as neutral rather than crashing a list of certificates.
    return { kind: 'neutral', daysLeft: null, windowMonths: null }
  }
  const daysLeft = daysUntil(expires, today)
  if (daysLeft < 0) return { kind: 'overdue', daysLeft, windowMonths: null }
  const windowMonths = activeWindow(expires, today, windows.monthsBefore)
  if (daysLeft === 0 || windowMonths !== null) return { kind: 'due', daysLeft, windowMonths }
  return { kind: 'ok', daysLeft, windowMonths: null }
}

/** Sort weight: the most urgent status first. */
export function statusRank(kind: StatusKind): number {
  switch (kind) {
    case 'overdue':
      return 0
    case 'due':
      return 1
    case 'ok':
      return 2
    case 'info':
      return 3
    case 'neutral':
      return 4
  }
}
