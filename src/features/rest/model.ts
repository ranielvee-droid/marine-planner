/**
 * Rest hours: the view state and its pure helpers (no React). The rules are in `domain/restHours.ts`.
 *
 * A ship's date is normally one record. At the date line a date can come twice (another offset) or not at all, so
 * a day on the screen is named by its date and, when it needs one, its clock (`?clock=`).
 */
import { shiftMonth } from '@/domain/jobOrders'
import {
  type CheckedDay,
  DAY_MIN,
  type FirstBreach,
  type RestRule,
  type StopWorkBy,
  type TimelineInput,
  WEEK_MIN,
  type WorkBlock,
  checkDays,
  firstBreachAhead,
  prepareTimeline,
  restBetween,
  stopWorkBy,
} from '@/domain/restHours'
import type { RestDay, WatchSchedule, Ymd } from '@/domain/types'
import { addDaysYmd, diffDaysYmd, isValidYmd, ymdFromDate } from '@/domain/ymd'

export const REST_BASE = '/planner/rest'
/** Records read before and after the shown days: the 7-day check of the first one, and the 7 days ahead of the last. */
export const REST_LEAD_DAYS = 9
export const REST_TAIL_DAYS = 9
/** From this offset on, crossing the date line is possible and "Repeat this date" is offered. */
export const DATE_LINE_OFFSET = 11 * 60

/** `YYYY-MM`. */
export type Month = string

export function monthOf(day: Ymd): Month {
  return day.slice(0, 7)
}

export function isMonth(value: unknown): value is Month {
  return typeof value === 'string' && /^\d{4}-\d{2}$/.test(value) && isValidYmd(`${value}-01`)
}

export function stepMonth(month: Month, step: -1 | 1): Month {
  return monthOf(shiftMonth(`${month}-01`, step))
}

/** Every date of the month, first to last. */
export function monthDays(month: Month): Ymd[] {
  const days: Ymd[] = []
  for (let day: Ymd | null = `${month}-01`; day && monthOf(day) === month; day = addDaysYmd(day, 1)) days.push(day)
  return days
}

/** The dates to read for a month. */
export function monthRange(month: Month): { from: Ymd; to: Ymd } {
  const days = monthDays(month)
  const first = days[0] ?? `${month}-01`
  const last = days[days.length - 1] ?? first
  return { from: addDaysYmd(first, -REST_LEAD_DAYS) ?? first, to: addDaysYmd(last, REST_TAIL_DAYS) ?? last }
}

export function dayPath(day: Ymd, clock?: number | null): string {
  return `${REST_BASE}/${day}${clock === undefined || clock === null ? '' : `?clock=${clock}`}`
}

/** The offset in `?clock=`, or null. */
export function clockFrom(search: URLSearchParams): number | null {
  const raw = search.get('clock')
  if (raw === null || !/^-?\d{1,3}$/.test(raw)) return null
  return Math.abs(Number(raw)) <= 840 ? Number(raw) : null
}

/** The date and minute of the ship's day at an absolute minute. */
export function shipClock(minute: number, offsetMinutes: number): { day: Ymd; minutes: number } {
  const local = Math.floor(minute) + offsetMinutes
  return { day: ymdFromDate(new Date(local * 60_000), 'utc'), minutes: ((local % DAY_MIN) + DAY_MIN) % DAY_MIN }
}

/** The planned watches for the time ahead; null for day work or when no schedule is set. */
export function planOf(schedule: WatchSchedule | null, offsetMinutes: number): TimelineInput['plan'] {
  if (!schedule || schedule.pattern === 'none' || schedule.blocks.length === 0) return null
  return { blocks: schedule.blocks, offsetMinutes }
}

/**
 * The ship's time to start a new record with: now's for today and later, else that of the nearest recorded day
 * (the earlier one when two are as near). It can be changed on the day itself.
 */
export function defaultOffset(day: Ymd, days: readonly RestDay[], today: Ymd, currentOffset: number): number {
  if (day >= today) return currentOffset
  let best: { distance: number; offset: number } | null = { distance: Math.abs(diffDaysYmd(today, day) ?? 0), offset: currentOffset }
  for (const d of days) {
    const distance = Math.abs(diffDaysYmd(day, d.day) ?? Infinity)
    if (distance < best.distance || (distance === best.distance && d.day <= day)) best = { distance, offset: d.offsetMinutes }
  }
  return best.offset
}

export interface RestRow {
  key: string
  day: Ymd
  /** The clock that tells this row from another of the same date; null when the date comes once. */
  clock: number | null
  /** recorded: a row in the record. missing: past or today, nothing recorded. ahead: later than today. skipped: the date line. */
  kind: 'recorded' | 'missing' | 'ahead' | 'skipped'
  checked: CheckedDay<RestDay> | null
  /** Planned, over, and not yet confirmed. */
  toConfirm: boolean
}

export interface MonthInput {
  month: Month
  days: readonly RestDay[]
  now: number
  today: Ymd
  offsetMinutes: number
  plan: TimelineInput['plan']
}

function isRecorded(row: CheckedDay<RestDay>): boolean {
  return row.source.work !== null
}

/** The month's rows, latest first. */
export function monthRows({ month, days, now, today, offsetMinutes, plan }: MonthInput): RestRow[] {
  const checked = checkDays(days, now, plan)
  const rows: RestRow[] = []
  for (const day of monthDays(month)) {
    const own = checked.filter((c) => c.source.day === day)
    const several = own.length > 1
    // Today again at another clock, after a day that has ended: the date is repeated at the date line.
    const again = day === today && own.length > 0 && own.every((c) => c.end <= now)
    for (const c of own) {
      const clock = several || again ? c.source.offsetMinutes : null
      rows.push({
        key: `${day}${clock === null ? '' : `@${clock}`}`,
        day,
        clock,
        kind: isRecorded(c) ? 'recorded' : day > today ? 'ahead' : 'missing',
        checked: c,
        toConfirm: isRecorded(c) && c.source.confirmedAt === null && c.end <= now,
      })
    }
    if (own.length === 0) rows.push({ key: day, day, clock: null, kind: isSkipped(day, checked) ? 'skipped' : day > today ? 'ahead' : 'missing', checked: null, toConfirm: false })
    if (again) rows.push({ key: `${day}@${offsetMinutes}`, day, clock: offsetMinutes, kind: 'missing', checked: null, toConfirm: false })
  }
  return rows.reverse()
}

/** True when the days before and after leave no time for this date: it was skipped at the date line. */
export function isSkipped(day: Ymd, checked: readonly CheckedDay<RestDay>[]): boolean {
  const before = checked.findLast((c) => c.source.day < day)
  const after = checked.find((c) => c.source.day > day)
  if (!before || !after || diffDaysYmd(after.source.day, before.source.day) !== 2) return false
  return after.start - before.start < 1.5 * DAY_MIN
}

export interface MonthSummary {
  recorded: number
  /** Days over (or today) with nothing recorded, from signing on. */
  missing: number
  breaches: number
  toConfirm: number
}

export function monthSummary(rows: readonly RestRow[], since: Ymd | null): MonthSummary {
  return {
    recorded: rows.filter((r) => r.kind === 'recorded').length,
    missing: rows.filter((r) => r.kind === 'missing' && (since === null || r.day >= since)).length,
    breaches: rows.filter((r) => r.checked?.state === 'breach').length,
    toConfirm: rows.filter((r) => r.toConfirm).length,
  }
}

/** The days "Fill from my watches" records: over or today, not recorded, not before signing on. Earliest first. */
export function fillableDays(rows: readonly RestRow[], since: Ymd | null): RestRow[] {
  return rows.filter((r) => r.kind === 'missing' && r.checked === null && since !== null && r.day >= since).reverse()
}

export interface RestNow {
  stop: StopWorkBy
  /** Rest in the last 24 h and 7 days, and how much of that time nobody recorded. */
  last24: { rest: number; unknown: number }
  last7: { rest: number; unknown: number }
  /** The first breach the plan leads to in the next 7 days. */
  ahead: FirstBreach | null
  /** Anything recorded in the last 7 days. */
  started: boolean
  /** Now is work, by the record or the plan. */
  working: boolean
}

export function restNow(days: readonly RestDay[], now: number, plan: TimelineInput['plan']): RestNow {
  const timeline = prepareTimeline({ days, from: now - WEEK_MIN - 2 * DAY_MIN, to: now + WEEK_MIN + 2 * DAY_MIN, now, plan })
  const last7 = restBetween(timeline, now - WEEK_MIN, now)
  return {
    stop: stopWorkBy(days, now),
    last24: restBetween(timeline, now - DAY_MIN, now),
    last7,
    ahead: firstBreachAhead(timeline),
    started: last7.unknown < WEEK_MIN,
    working: timeline.segments.some((s) => s.state === 'work' && s.start <= now && s.end > now),
  }
}

/** How the "now" status is shown: one word and its kind, shared by Home, the Planner and Rest hours. */
export type RestNowState = 'start' | 'unknown' | 'breached' | 'ahead' | 'soon' | 'ok'

/** Minutes before the latest time to stop from which it is shown as close. */
export const STOP_SOON_MIN = 120

export function restNowState(status: RestNow, now: number): RestNowState {
  if (!status.started) return 'start'
  if (status.stop.state === 'unknown') return 'unknown'
  if (status.stop.state === 'breached') return 'breached'
  if (status.ahead) return 'ahead'
  // At rest there is nothing to stop: only work in progress is close to its limit.
  return status.working && status.stop.at - now <= STOP_SOON_MIN ? 'soon' : 'ok'
}

/** Work blocks of a watch schedule, cut to a day. */
export function watchWork(schedule: WatchSchedule | null): WorkBlock[] | null {
  return planOf(schedule, 0)?.blocks.map((b) => ({ ...b })) ?? null
}

/** Rest as hours with one decimal, the way the record forms have it: 630 → "10.5". */
export function decimalHours(minutes: number): string {
  return (Math.floor(minutes / 6) / 10).toFixed(1)
}

export interface ExportRow {
  day: Ymd
  /** open: today or later, so not a record yet. */
  kind: 'recorded' | 'open' | 'missing' | 'skipped'
  assignmentId: string | null
  offsetMinutes: number | null
  length: number
  work: WorkBlock[]
  /** Rests that count, for the printed line. */
  rests: WorkBlock[]
  rest: number | null
  least24: number | null
  least7: number | null
  /** The rules broken that day. */
  breaches: RestRule[]
  /** The days before are not all recorded, so not every rule could be checked. */
  incomplete: boolean
  confirmed: boolean
  comment: string
}

/** The month as the record prints it: first day first. Days not recorded, and days not over yet, are left blank. */
export function exportRows(input: MonthInput): ExportRow[] {
  return monthRows(input)
    .reverse()
    .map((row) => {
      const c = row.checked
      if (!c || row.kind !== 'recorded' || c.end > input.now) {
        const kind = row.kind === 'skipped' ? 'skipped' : row.day >= input.today ? 'open' : 'missing'
        return { day: row.day, kind, assignmentId: null, offsetMinutes: null, length: DAY_MIN, work: [], rests: [], rest: null, least24: null, least7: null, breaches: [], incomplete: false, confirmed: false, comment: '' }
      }
      const checks = c.checks
      return {
        day: row.day,
        kind: 'recorded',
        assignmentId: c.source.assignmentId,
        offsetMinutes: c.source.offsetMinutes,
        length: c.length,
        work: [...(c.source.work ?? [])],
        rests: c.rests,
        rest: c.rest,
        least24: checks?.day.value ?? null,
        least7: checks?.week.value ?? null,
        breaches: checks ? Object.values(checks).filter((r) => r.state === 'breach').map((r) => r.rule) : [],
        incomplete: checks ? Object.values(checks).some((r) => r.state === 'incomplete') : false,
        confirmed: c.source.confirmedAt !== null,
        comment: c.source.comment ?? '',
      }
    })
}

/** The record a day on the screen shows: the one at its clock, else the latest of that date. */
export function findRecord(days: readonly RestDay[], day: Ymd, clock: number | null): RestDay | null {
  return days.findLast((d) => d.day === day && (clock === null || d.offsetMinutes === clock)) ?? null
}

/** The same date on the other side of the date line. */
export function acrossDateLine(offsetMinutes: number): number {
  return offsetMinutes > 0 ? offsetMinutes - DAY_MIN : offsetMinutes + DAY_MIN
}
