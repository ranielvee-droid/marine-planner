/**
 * Home-leave planner arithmetic (pure; lead interpretation 5). Dates are ship-time `YYYY-MM-DD`;
 * leave days are inclusive (a leave starting and ending on the same day is 1 day).
 */
import type { HomeLeavePlan, Ymd } from './types'
import { addDaysYmd, compareYmd, diffDaysYmd, isValidYmd } from './ymd'

type PlanLike = Pick<HomeLeavePlan, 'leaveStartDate' | 'plannedLeaveDays' | 'leaveEndDate' | 'targetJoiningDate'>

/** The explicit end date, else start + planned days − 1; null when neither is known. */
export function leaveEndDate(plan: PlanLike): Ymd | null {
  if (isValidYmd(plan.leaveEndDate)) return plan.leaveEndDate
  if (isValidYmd(plan.leaveStartDate) && plan.plannedLeaveDays !== null && plan.plannedLeaveDays > 0) {
    return addDaysYmd(plan.leaveStartDate, plan.plannedLeaveDays - 1)
  }
  return null
}

export interface HomeLeaveSummary {
  /** Not started, on leave, or over (relative to today); null without a start date. */
  phase: 'before' | 'on_leave' | 'after' | null
  leaveStart: Ymd | null
  leaveEnd: Ymd | null
  /** Inclusive length of the leave; null without both ends. */
  totalDays: number | null
  /** Leave days left including today (0 once over; the full length before it starts). */
  daysRemaining: number | null
  /** Days from today to the target joining date (negative once passed). */
  daysToJoining: number | null
  /**
   * The date documents must last until: the target joining date, else the day after the leave.
   * Pass it to `documentsForNextContract`.
   */
  documentsCheckDate: Ymd | null
}

export function homeLeaveSummary(plan: PlanLike, today: Ymd): HomeLeaveSummary {
  const start = isValidYmd(plan.leaveStartDate) ? plan.leaveStartDate : null
  const end = leaveEndDate(plan)
  const totalDays = start && end ? Math.max(0, (diffDaysYmd(end, start) ?? -1) + 1) : null
  let phase: HomeLeaveSummary['phase'] = null
  let daysRemaining: number | null = null
  if (start && isValidYmd(today)) {
    if (compareYmd(today, start) < 0) {
      phase = 'before'
      daysRemaining = totalDays
    } else if (end && compareYmd(today, end) > 0) {
      phase = 'after'
      daysRemaining = 0
    } else {
      phase = 'on_leave'
      daysRemaining = end ? (diffDaysYmd(end, today) ?? 0) + 1 : null
    }
  }
  const joining = isValidYmd(plan.targetJoiningDate) ? plan.targetJoiningDate : null
  return {
    phase,
    leaveStart: start,
    leaveEnd: end,
    totalDays,
    daysRemaining,
    daysToJoining: joining && isValidYmd(today) ? diffDaysYmd(joining, today) : null,
    documentsCheckDate: joining ?? (end ? addDaysYmd(end, 1) : null),
  }
}
