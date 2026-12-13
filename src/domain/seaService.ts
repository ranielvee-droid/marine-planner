/**
 * Sea service record (brief §6.1 c, lead interpretation 4): contracts from the Ship tab plus
 * manual past entries, totals by rank, overlap warnings and the time remaining toward the owner's
 * target (2nd Officer).
 *
 * Day counting is the Phase 1 rule (`src/features/me/seaService.ts`): inclusive of sign-on and
 * sign-off day, a running contract counts up to today, a finished contract without a sign-off date
 * has no known length. `serviceSpan` here is the same function (tests check they agree).
 * Service is never counted in the future: `mergeSeaService` caps every period's end at today
 * and gives a period that starts after today 0 days (it is listed, not counted).
 * Overlapping periods are reported and counted once: the overlapping days go to the record that
 * started first, so rank totals add up to the overall total.
 */
import type { SeaServiceEntry, Ship, ShipAssignment, Ymd } from './types'
import { addDaysYmd, addMonthsYmd, compareYmd, diffDaysYmd, isValidYmd } from './ymd'

/** Average month length used for "months of sea service" targets (365.25 / 12). */
export const DAYS_PER_MONTH = 30.4375

export interface ServiceSpan {
  /** Inclusive day count. */
  days: number
  /** Whole calendar months in the span, and the days left over. */
  months: number
  remainderDays: number
}

/** Span from sign-on to sign-off (or `today` while running). Null when unknown or reversed. */
export function serviceSpan(signOn: Ymd | null, signOff: Ymd | null, today: Ymd): ServiceSpan | null {
  if (!signOn) return null
  const end = signOff ?? today
  const inclusive = diffDaysYmd(end, signOn)
  if (inclusive === null || inclusive < 0) return null
  const endExclusive = addDaysYmd(end, 1)
  if (!endExclusive) return null
  let months = 0
  while (months < 1200) {
    const next = addMonthsYmd(signOn, months + 1)
    if (!next || compareYmd(next, endExclusive) > 0) break
    months += 1
  }
  const monthStart = addMonthsYmd(signOn, months)
  const remainderDays = monthStart ? (diffDaysYmd(endExclusive, monthStart) ?? 0) : 0
  return { days: inclusive + 1, months, remainderDays }
}

/** Splits a day count into average months (30.4375 d) and remaining days, for totals. */
export function daysToMonths(days: number): { months: number; days: number } {
  const months = Math.floor(days / DAYS_PER_MONTH)
  return { months, days: Math.round(days - months * DAYS_PER_MONTH) }
}

export interface SeaServiceRecord {
  /** `assignment:<id>` or `manual:<id>`. */
  key: string
  source: 'assignment' | 'manual'
  sourceId: string
  vesselName: string
  vesselType: string | null
  flag: string | null
  company: string | null
  imo: string | null
  grt: number | null
  kw: number | null
  rank: string
  signOnDate: Ymd | null
  /** Actual sign-off; null while running (or unknown). */
  signOffDate: Ymd | null
  isCurrent: boolean
  /** Inclusive days up to today; 0 for a period that starts after today; null when the length is unknown. */
  days: number | null
  /** Last day counted (sign-off, or today while running or when sign-off is later); null when unknown or not started. */
  endDate: Ymd | null
}

type AssignmentLike = Pick<ShipAssignment, 'id' | 'shipId' | 'rank' | 'signOnDate' | 'signOffDate' | 'isCurrent'>
type ShipLike = Pick<Ship, 'id' | 'name' | 'shipType' | 'flag' | 'imo' | 'grt' | 'kw'>
type EntryLike = Pick<SeaServiceEntry, 'id' | 'vesselName' | 'vesselType' | 'flag' | 'company' | 'grt' | 'kw' | 'rank' | 'signOnDate' | 'signOffDate'>

function spanOf(signOn: Ymd | null, signOff: Ymd | null, running: boolean, today: Ymd): { days: number | null; endDate: Ymd | null } {
  // A finished period without a sign-off date has no known length (Phase 1 rule).
  if (!running && !signOff) return { days: null, endDate: null }
  // Not started yet (a planned contract, a typo in the year): listed, never counted.
  if (signOn && isValidYmd(signOn) && isValidYmd(today) && compareYmd(signOn, today) > 0) {
    return signOff && isValidYmd(signOff) && compareYmd(signOff, signOn) < 0 ? { days: null, endDate: null } : { days: 0, endDate: null }
  }
  // Days after today are not served yet: the span ends today at the latest.
  const end = signOff && isValidYmd(signOff) && isValidYmd(today) && compareYmd(signOff, today) > 0 ? today : signOff
  const span = serviceSpan(signOn, end, today)
  return span ? { days: span.days, endDate: end ?? today } : { days: null, endDate: null }
}

/**
 * Why a manual sea-service period's dates cannot be saved, or null: sign-off before sign-on
 * (`reversed`) or sign-off after today (`future`). Unset dates are not an error here.
 */
export function seaServiceDatesError(signOn: Ymd | null | undefined, signOff: Ymd | null | undefined, today: Ymd): 'reversed' | 'future' | null {
  if (signOn && signOff && isValidYmd(signOn) && isValidYmd(signOff) && compareYmd(signOff, signOn) < 0) return 'reversed'
  if (signOff && isValidYmd(signOff) && compareYmd(signOff, today) > 0) return 'future'
  return null
}

/**
 * One list from contracts (with their ships) and manual entries, newest sign-on first, undated
 * last. A contract counts as running while `isCurrent` and not signed off.
 */
export function mergeSeaService(
  assignments: readonly AssignmentLike[],
  ships: readonly ShipLike[],
  entries: readonly EntryLike[],
  today: Ymd,
): SeaServiceRecord[] {
  const shipById = new Map(ships.map((s) => [s.id, s]))
  const records: SeaServiceRecord[] = []
  for (const a of assignments) {
    const ship = shipById.get(a.shipId)
    records.push({
      key: `assignment:${a.id}`,
      source: 'assignment',
      sourceId: a.id,
      vesselName: ship?.name ?? '',
      vesselType: ship?.shipType ?? null,
      flag: ship?.flag ?? null,
      company: null,
      imo: ship?.imo ?? null,
      grt: ship?.grt ?? null,
      kw: ship?.kw ?? null,
      rank: a.rank,
      signOnDate: a.signOnDate,
      signOffDate: a.signOffDate,
      isCurrent: a.isCurrent,
      ...spanOf(a.signOnDate, a.signOffDate, a.isCurrent, today),
    })
  }
  for (const e of entries) {
    records.push({
      key: `manual:${e.id}`,
      source: 'manual',
      sourceId: e.id,
      vesselName: e.vesselName,
      vesselType: e.vesselType,
      flag: e.flag,
      company: e.company,
      imo: null,
      grt: e.grt,
      kw: e.kw,
      rank: e.rank,
      signOnDate: e.signOnDate,
      signOffDate: e.signOffDate,
      isCurrent: false,
      ...spanOf(e.signOnDate, e.signOffDate, false, today),
    })
  }
  return records.sort((x, y) => {
    if (x.signOnDate === null || y.signOnDate === null) return x.signOnDate === y.signOnDate ? 0 : x.signOnDate === null ? 1 : -1
    return compareYmd(y.signOnDate, x.signOnDate)
  })
}

export interface SeaServiceOverlap {
  /** Record keys; `a` started first. */
  a: string
  b: string
  from: Ymd
  to: Ymd
  /** Inclusive overlapping days. */
  days: number
}

export interface RankTotal {
  /** The rank as first written (grouping ignores case and extra spaces). */
  rank: string
  /** Days counted once (overlaps removed). */
  days: number
  records: number
  countsTowardTarget: boolean
}

export interface SeaServiceTarget {
  targetMonths: number
  targetDays: number
  /** Days in counting ranks (overlaps removed). */
  countedDays: number
  /** Whole days still needed; 0 once reached. */
  remainingDays: number
  /** 0–1. */
  progress: number
  reached: boolean
}

export interface SeaServiceTotals {
  /** Days served, each calendar day once. */
  totalDays: number
  /** Sum of every record's own days (counts overlaps twice; shown only to explain a warning). */
  sumOfRecordDays: number
  byRank: RankTotal[]
  overlaps: SeaServiceOverlap[]
  /** Days in counting ranks. */
  countingDays: number
  /** Null when no target is set (owner decision: no default). */
  target: SeaServiceTarget | null
  /** Records whose length is unknown (no dates, reversed dates, or no sign-off on a past contract). */
  undatedKeys: string[]
}

export interface SeaServiceSettings {
  targetMonths: number | null
  countingRanks: readonly string[]
}

function normalizeRank(rank: string): string {
  return rank.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** True when `rank` contains one of the counting fragments (case and spacing ignored). */
export function rankCounts(rank: string, countingRanks: readonly string[]): boolean {
  const r = normalizeRank(rank)
  if (r === '') return false
  return countingRanks.some((fragment) => {
    const f = normalizeRank(fragment)
    return f !== '' && r.includes(f)
  })
}

/** Days between two inclusive date ranges' overlap, or null when they do not overlap. */
function overlapOf(aStart: Ymd, aEnd: Ymd, bStart: Ymd, bEnd: Ymd): { from: Ymd; to: Ymd; days: number } | null {
  const from = compareYmd(aStart, bStart) >= 0 ? aStart : bStart
  const to = compareYmd(aEnd, bEnd) <= 0 ? aEnd : bEnd
  if (compareYmd(from, to) > 0) return null
  return { from, to, days: (diffDaysYmd(to, from) ?? 0) + 1 }
}

/**
 * Totals over merged records. Overlapping days are counted once and given to the record that
 * started first (ties: the longer one, then the key), so rank totals add up to `totalDays`.
 */
export function seaServiceTotals(records: readonly SeaServiceRecord[], settings: SeaServiceSettings): SeaServiceTotals {
  const dated = records
    .filter((r): r is SeaServiceRecord & { signOnDate: Ymd; endDate: Ymd; days: number } => r.days !== null && isValidYmd(r.signOnDate) && isValidYmd(r.endDate))
    .sort((x, y) => compareYmd(x.signOnDate, y.signOnDate) || y.days - x.days || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0))
  const datedKeys = new Set(dated.map((r) => r.key))
  // Periods that start after today (days 0, no end) are not "unknown length": they are not counted yet.
  const undatedKeys = records.filter((r) => !datedKeys.has(r.key) && r.days !== 0).map((r) => r.key)

  const overlaps: SeaServiceOverlap[] = []
  for (let i = 0; i < dated.length; i += 1) {
    for (let j = i + 1; j < dated.length; j += 1) {
      const a = dated[i]
      const b = dated[j]
      if (!a || !b) continue
      if (compareYmd(b.signOnDate, a.endDate) > 0) continue
      const o = overlapOf(a.signOnDate, a.endDate, b.signOnDate, b.endDate)
      if (o) overlaps.push({ a: a.key, b: b.key, ...o })
    }
  }

  // Sweep in start order; `coveredUntil` is the last day already counted.
  let coveredUntil: Ymd | null = null
  let totalDays = 0
  const rankMap = new Map<string, RankTotal>()
  for (const r of dated) {
    let start: Ymd = r.signOnDate
    if (coveredUntil !== null && compareYmd(start, coveredUntil) <= 0) start = addDaysYmd(coveredUntil, 1) ?? start
    const own = compareYmd(start, r.endDate) <= 0 ? (diffDaysYmd(r.endDate, start) ?? 0) + 1 : 0
    if (coveredUntil === null || compareYmd(r.endDate, coveredUntil) > 0) coveredUntil = r.endDate
    totalDays += own
    const key = normalizeRank(r.rank)
    const entry = rankMap.get(key) ?? { rank: r.rank.trim(), days: 0, records: 0, countsTowardTarget: rankCounts(r.rank, settings.countingRanks) }
    entry.days += own
    entry.records += 1
    rankMap.set(key, entry)
  }
  const byRank = [...rankMap.values()].sort((a, b) => b.days - a.days || a.rank.localeCompare(b.rank))
  const countingDays = byRank.filter((r) => r.countsTowardTarget).reduce((sum, r) => sum + r.days, 0)
  const sumOfRecordDays = dated.reduce((sum, r) => sum + r.days, 0)

  let target: SeaServiceTarget | null = null
  if (settings.targetMonths !== null && Number.isFinite(settings.targetMonths) && settings.targetMonths >= 0) {
    const targetDays = settings.targetMonths * DAYS_PER_MONTH
    const remainingDays = Math.max(0, Math.ceil(targetDays - countingDays))
    target = {
      targetMonths: settings.targetMonths,
      targetDays,
      countedDays: countingDays,
      remainingDays,
      progress: targetDays === 0 ? 1 : Math.min(1, countingDays / targetDays),
      reached: remainingDays === 0,
    }
  }
  return { totalDays, sumOfRecordDays, byRank, overlaps, countingDays, target, undatedKeys }
}
