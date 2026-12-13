/**
 * Sea-service arithmetic for the Me tab (and the Ship tab's earlier contracts).
 * Days are counted inclusively, the way discharge books count them: signing on and off on the
 * same day is one day of service.
 */
import type { ShipAssignment, Ymd } from '@/domain/types'
import { addDaysYmd, addMonthsYmd, compareYmd, diffDaysYmd } from '@/domain/ymd'

export interface ServiceSpan {
  /** Inclusive day count. */
  days: number
  /** Whole calendar months in the span, and the days left over. */
  months: number
  remainderDays: number
}

/** Span from sign-on to sign-off (or `today` for a running contract). Null when unknown or reversed. */
export function serviceSpan(signOn: Ymd | null, signOff: Ymd | null, today: Ymd): ServiceSpan | null {
  if (!signOn) return null
  const end = signOff ?? today
  const inclusive = diffDaysYmd(end, signOn)
  if (inclusive === null || inclusive < 0) return null
  const endExclusive = addDaysYmd(end, 1)
  if (!endExclusive) return null
  let months = 0
  // Largest whole number of months that still fits; a contract is at most a few years long.
  while (months < 1200) {
    const next = addMonthsYmd(signOn, months + 1)
    if (!next || compareYmd(next, endExclusive) > 0) break
    months += 1
  }
  const monthStart = addMonthsYmd(signOn, months)
  const remainderDays = monthStart ? (diffDaysYmd(endExclusive, monthStart) ?? 0) : 0
  return { days: inclusive + 1, months, remainderDays }
}

export function assignmentSpan(a: Pick<ShipAssignment, 'signOnDate' | 'signOffDate' | 'isCurrent'>, today: Ymd): ServiceSpan | null {
  // A finished contract without a sign-off date has no known length.
  if (!a.isCurrent && !a.signOffDate) return null
  return serviceSpan(a.signOnDate, a.signOffDate, today)
}

/** Total days over all contracts with a known length. Overlaps are not merged (rare; shown as entered). */
export function totalServiceDays(assignments: readonly Pick<ShipAssignment, 'signOnDate' | 'signOffDate' | 'isCurrent'>[], today: Ymd): number {
  return assignments.reduce((sum, a) => sum + (assignmentSpan(a, today)?.days ?? 0), 0)
}
