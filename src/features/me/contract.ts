/**
 * Contract tracker and home-leave arithmetic for the Me screens (pure). The contract figures are
 * Home's (`contractSummary`: day 1 is the sign-on day), so Me and Home always show the same "day
 * 46 of 182". Leave days are inclusive (domain/homeLeave).
 */
import { homeLeaveSummary, type HomeLeaveSummary } from '@/domain/homeLeave'
import { daysToMonths, mergeSeaService, seaServiceTotals, type SeaServiceRecord, type SeaServiceSettings, type SeaServiceTotals } from '@/domain/seaService'
import type { HomeLeavePlan, Ship, ShipAssignment, Ymd } from '@/domain/types'
import { addDaysYmd, diffDaysYmd, isValidYmd } from '@/domain/ymd'

import type { MeData } from './useMeData'

export interface CurrentContract {
  assignment: ShipAssignment
  ship: Ship | null
}

export function currentContract(data: Pick<MeData, 'assignments' | 'ships'>): CurrentContract | null {
  const assignment = data.assignments.find((a) => a.isCurrent && !a.signOffDate) ?? null
  if (!assignment) return null
  return { assignment, ship: data.ships.find((s) => s.id === assignment.shipId) ?? null }
}

/** The plan tied to the current contract, else the newest plan; null when there is none. */
export function leavePlanFor(plans: readonly HomeLeavePlan[], assignmentId: string | null): HomeLeavePlan | null {
  if (assignmentId) {
    const tied = plans.filter((p) => p.assignmentId === assignmentId)
    if (tied.length > 0) return tied[0] ?? null
  }
  return plans[0] ?? null
}

export type PlanFields = Pick<HomeLeavePlan, 'leaveStartDate' | 'plannedLeaveDays' | 'leaveEndDate' | 'targetJoiningDate'>

/**
 * The plan as the planner reads it: a missing leave start defaults to the contract's planned
 * sign-off date (`startIsDefault` says so).
 */
export function effectivePlan(plan: PlanFields | null, plannedSignOff: Ymd | null): PlanFields & { startIsDefault: boolean } {
  const stored = plan ?? { leaveStartDate: null, plannedLeaveDays: null, leaveEndDate: null, targetJoiningDate: null }
  if (stored.leaveStartDate || !plannedSignOff) return { ...stored, startIsDefault: false }
  return { ...stored, leaveStartDate: plannedSignOff, startIsDefault: true }
}

export function leaveSummary(plan: PlanFields | null, plannedSignOff: Ymd | null, today: Ymd): HomeLeaveSummary & { startIsDefault: boolean } {
  const effective = effectivePlan(plan, plannedSignOff)
  return { ...homeLeaveSummary(effective, today), startIsDefault: effective.startIsDefault }
}

/** Planned days → end date (inclusive), or null. */
export function endFromDays(start: Ymd | null, days: number | null): Ymd | null {
  if (!start || !isValidYmd(start) || days === null || days <= 0) return null
  return addDaysYmd(start, days - 1)
}

/** End date → planned days (inclusive), or null when reversed or unknown. */
export function daysFromEnd(start: Ymd | null, end: Ymd | null): number | null {
  if (!start || !end) return null
  const diff = diffDaysYmd(end, start)
  return diff === null || diff < 0 ? null : diff + 1
}

// Sea service ----------------------------------------------------------------------------------

export interface ServiceView {
  records: SeaServiceRecord[]
  totals: SeaServiceTotals
}

export function serviceView(data: Pick<MeData, 'assignments' | 'ships' | 'entries'>, today: Ymd, settings: SeaServiceSettings): ServiceView {
  const records = mergeSeaService(data.assignments, data.ships, data.entries, today)
  return { records, totals: seaServiceTotals(records, settings) }
}

/** Days as years, months (30.4375 d) and days, for the Readouts. */
export function yearsMonthsDays(days: number): { years: number; months: number; days: number } {
  const split = daysToMonths(Math.max(0, days))
  // Rounding the remainder can reach a whole month (e.g. 30.4 d): carry it.
  let months = split.months
  let rest = split.days
  if (rest >= 30.4375) {
    months += 1
    rest = 0
  }
  return { years: Math.floor(months / 12), months: months % 12, days: rest }
}

export interface DurationUnits {
  years: string
  months: string
  days: string
}

/**
 * The one duration rule for the app and the CV: years, months (30.4375 d) and days from
 * `yearsMonthsDays`, leading zero units left out ("1 y 8 mo 17 d", "10 mo 16 d", "5 d").
 */
export function formatServiceDuration(days: number, units: DurationUnits): string {
  const split = yearsMonthsDays(days)
  const parts: string[] = []
  if (split.years > 0) parts.push(`${split.years} ${units.years}`)
  if (split.years > 0 || split.months > 0) parts.push(`${split.months} ${units.months}`)
  parts.push(`${split.days} ${units.days}`)
  return parts.join(' ')
}

/** GRT and kW with the locale's thousands separator ("32,000"); up to two decimals when entered. */
export function formatWhole(value: number, language: string): string {
  try {
    return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value)
  } catch {
    return new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(value)
  }
}
