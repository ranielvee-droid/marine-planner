/**
 * Calendar-date helpers for the UI kit's DateField. A date is a `YYYY-MM-DD` string (Ymd); there is no
 * time and no zone, so nothing here depends on the device clock except `localTodayYmd`.
 * Self-contained on purpose: the kit must not move when domain or lib date code changes.
 */

export type Ymd = string

export interface YmdParts {
  year: number
  /** 1..12 */
  month: number
  /** 1..31 */
  day: number
}

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0')
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

/** Days in a month (month 1..12). */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** Parts of a valid `YYYY-MM-DD` (year 1000..9999), or null. Rejects 2027-02-30 and the like. */
export function parseYmdParts(value: string | null | undefined): YmdParts | null {
  if (!value) return null
  const match = YMD.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null
  return { year, month, day }
}

export function isValidYmd(value: unknown): value is Ymd {
  return typeof value === 'string' && parseYmdParts(value) !== null
}

/** Builds a Ymd, clamping the day to the month (31 Feb → 28/29 Feb). */
export function toYmd(year: number, month: number, day: number): Ymd {
  const safeDay = Math.min(Math.max(1, day), daysInMonth(year, month))
  return `${pad(year, 4)}-${pad(month)}-${pad(safeDay)}`
}

/** Negative when a < b, 0 when equal, positive when a > b (Ymd strings sort lexically). */
export function compareYmd(a: Ymd, b: Ymd): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Clamp into [min, max]; either bound may be omitted. */
export function clampYmd(value: Ymd, min?: Ymd | null, max?: Ymd | null): Ymd {
  if (min && compareYmd(value, min) < 0) return min
  if (max && compareYmd(value, max) > 0) return max
  return value
}

export function isWithin(value: Ymd, min?: Ymd | null, max?: Ymd | null): boolean {
  return clampYmd(value, min, max) === value
}

/** Adds days (negative to subtract). */
export function addDaysYmd(value: Ymd, days: number): Ymd {
  const parts = parseYmdParts(value)
  if (!parts) return value
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + Math.trunc(days)))
  return toYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

/** Adds calendar months, keeping the day where it exists and otherwise clamping (31 Aug + 6 → 28/29 Feb). */
export function addMonthsYmd(value: Ymd, months: number): Ymd {
  const parts = parseYmdParts(value)
  if (!parts) return value
  const index = parts.year * 12 + (parts.month - 1) + Math.trunc(months)
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return toYmd(year, month, parts.day)
}

export function addYearsYmd(value: Ymd, years: number): Ymd {
  return addMonthsYmd(value, Math.trunc(years) * 12)
}

export interface YmdOffset {
  days?: number
  months?: number
  years?: number
}

/** Applies years, then months, then days. */
export function offsetYmd(value: Ymd, offset: YmdOffset): Ymd {
  let next = value
  if (offset.years) next = addYearsYmd(next, offset.years)
  if (offset.months) next = addMonthsYmd(next, offset.months)
  if (offset.days) next = addDaysYmd(next, offset.days)
  return next
}

/** Today on the device calendar (what the officer calls "today"). Callers on ship time pass `today` instead. */
export function localTodayYmd(now: Date = new Date()): Ymd {
  return toYmd(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/** Short month names for a locale, January first, without trailing dots ("Jun", not "Jun."). */
export function shortMonthNames(locale = 'en'): string[] {
  let format: Intl.DateTimeFormat
  try {
    format = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  } catch {
    format = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
  }
  return Array.from({ length: 12 }, (_, index) => format.format(new Date(Date.UTC(2001, index, 1))).replace(/\.$/, ''))
}

/** Long month names for a locale, January first. */
export function longMonthNames(locale = 'en'): string[] {
  let format: Intl.DateTimeFormat
  try {
    format = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
  } catch {
    format = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' })
  }
  return Array.from({ length: 12 }, (_, index) => format.format(new Date(Date.UTC(2001, index, 1))))
}

/** The no-break space (U+00A0) that holds a date or a number and its unit on one line. */
export const NBSP = '\u00A0'

/**
 * `13 Jun 2027` (DD Mon YYYY, day zero-padded). Empty string for an invalid value. The parts are joined
 * with no-break spaces, so a date never breaks inside (polish review #5); screen readers and text
 * matching treat U+00A0 as a space.
 */
export function formatYmdDisplay(value: Ymd | null | undefined, locale = 'en'): string {
  const parts = parseYmdParts(value)
  if (!parts) return ''
  return `${pad(parts.day)}${NBSP}${shortMonthNames(locale)[parts.month - 1]}${NBSP}${parts.year}`
}

const ENGLISH_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function monthFromName(name: string, locale: string): number | null {
  const needle = name.toLowerCase().replace(/\.$/, '')
  if (needle.length < 3) return null
  const lists = [ENGLISH_MONTHS, shortMonthNames(locale).map((m) => m.toLowerCase()), longMonthNames(locale).map((m) => m.toLowerCase()), longMonthNames('en').map((m) => m.toLowerCase())]
  for (const list of lists) {
    const index = list.findIndex((month) => month === needle || (needle.length >= 3 && month.startsWith(needle)) || needle.startsWith(month))
    if (index >= 0) return index + 1
  }
  if (needle === 'sept') return 9
  return null
}

/**
 * Lenient typed-date parser for keyboard users (DeX). Returns a valid Ymd or null. Accepts:
 * - year first: `2027-06-13`, `2027/6/13`, `2027.06.13`, `20270613`;
 * - day first with a four-digit year (as printed on most seafarers' papers): `13/06/2027`, `13.6.2027`, `13-06-2027`;
 * - month names in English or the UI locale: `13 Jun 2027`, `13 June 2027`, `13-Jun-2027`, `13Jun2027`, `Jun 13, 2027`.
 * Numeric dates are always read day first; a two-digit year is never guessed.
 */
export function parseLenientDate(raw: string, locale = 'en'): Ymd | null {
  const text = raw.trim().replace(/\s+/g, ' ')
  if (!text) return null
  const build = (year: number, month: number, day: number): Ymd | null => {
    if (month < 1 || month > 12 || day < 1 || year < 1000 || year > 9999) return null
    if (day > daysInMonth(year, month)) return null
    return toYmd(year, month, day)
  }
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(text)
  if (m) return build(Number(m[1]), Number(m[2]), Number(m[3]))
  m = /^(\d{4})[\s./-](\d{1,2})[\s./-](\d{1,2})$/.exec(text)
  if (m) return build(Number(m[1]), Number(m[2]), Number(m[3]))
  m = /^(\d{1,2})[\s./-](\d{1,2})[\s./-](\d{4})$/.exec(text)
  if (m) return build(Number(m[3]), Number(m[2]), Number(m[1]))
  // Day, month name, year: "13 Jun 2027", "13-Jun-2027", "13Jun2027", "13 June, 2027".
  m = /^(\d{1,2})[\s./-]?([\p{L}]+\.?)[\s./,-]*(\d{4})$/u.exec(text)
  if (m) {
    const month = monthFromName(m[2] ?? '', locale)
    return month ? build(Number(m[3]), month, Number(m[1])) : null
  }
  // Month name, day, year: "Jun 13 2027", "June 13, 2027".
  m = /^([\p{L}]+\.?)[\s./-]?(\d{1,2})[\s./,-]+(\d{4})$/u.exec(text)
  if (m) {
    const month = monthFromName(m[1] ?? '', locale)
    return month ? build(Number(m[3]), month, Number(m[2])) : null
  }
  return null
}
