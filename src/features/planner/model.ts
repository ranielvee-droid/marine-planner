/**
 * The duty calendar's view state and its pure helpers (no React).
 *
 * The view (Day, Week, Month) sets the range of the agenda and the shape of the calendar:
 * - Day: the selected day, with its watches as time blocks; the calendar is the week strip.
 * - Week: the selected week, a section per day; the calendar is the week strip.
 * - Month: the selected day; the calendar is the month grid.
 * The selected date lives in the URL (`?date=`), so Back, the detail routes and deep links keep it.
 */
import { addDaysYmd, isValidYmd } from '@/domain/ymd'
import { shiftMonth, startOfWeek, weekDays } from '@/domain/jobOrders'
import type { Ymd } from '@/domain/types'

export const PLANNER_VIEWS = ['day', 'week', 'month'] as const
export type PlannerView = (typeof PLANNER_VIEWS)[number]

export const PLANNER_BASE = '/planner'
export const NEW_JOB_PATH = '/planner/jobs/new'

export function jobPath(id: string): string {
  return `/planner/jobs/${encodeURIComponent(id)}`
}

export function isPlannerView(value: unknown): value is PlannerView {
  return typeof value === 'string' && (PLANNER_VIEWS as readonly string[]).includes(value)
}

/** The date in the URL, else today. */
export function selectedDateFrom(search: URLSearchParams, today: Ymd): Ymd {
  const date = search.get('date')
  return date && isValidYmd(date) ? date : today
}

/** The days the agenda shows for a view. */
export function agendaDays(view: PlannerView, selected: Ymd): Ymd[] {
  return view === 'week' ? weekDays(selected) : [selected]
}

/** The selected date one step back or forward: a day, a week or a month. */
export function stepDate(view: PlannerView, selected: Ymd, direction: -1 | 1): Ymd {
  if (view === 'month') return shiftMonth(selected, direction)
  if (view === 'week') return addDaysYmd(selected, 7 * direction) ?? selected
  return addDaysYmd(selected, direction) ?? selected
}

/** The calendar's own paging (the week strip moves by weeks, the month grid by months). */
export function stepCalendar(view: PlannerView, selected: Ymd, direction: -1 | 1): Ymd {
  return view === 'month' ? shiftMonth(selected, direction) : (addDaysYmd(selected, 7 * direction) ?? selected)
}

/** True when `day` is in the same week (Monday first) as `selected`. */
export function sameWeek(day: Ymd, selected: Ymd): boolean {
  return startOfWeek(day) === startOfWeek(selected)
}

/** The search string with `date` and `view` set (other parameters kept). */
export function withParams(search: string, params: { date?: Ymd | null; view?: PlannerView | null }): string {
  const next = new URLSearchParams(search)
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    if (value === null) next.delete(key)
    else next.set(key, value)
  }
  const qs = next.toString()
  return qs ? `?${qs}` : ''
}
