/**
 * Job orders on the duty calendar (pure: no React, no database; "now" is always an argument).
 *
 * - Ship moments: a date and an optional time on the ship's clock, kept as a UTC instant plus the
 *   offset in force when it was entered (`ShipMoment`). A moment without a time is the whole ship's day.
 * - Health: overdue (the due moment has passed and the job is not done), due soon (within 24 h), open,
 *   done.
 * - Reminders: when the notification fires.
 * - The agenda: one or more ship's days that merge the watch blocks of the schedule with the job orders,
 *   overdue and in-progress work pinned on top (craft rules E3 Von Restorff, E4 Zeigarnik).
 * - Postel's law for what is typed: dates in many forms, times as "14:30", "1430", "14.30", "2:30 pm".
 */
import { parseLenientDate } from '@/design/dates'
import { isInBlock, sortBlocks } from '@/features/home/dashboard'

import type { JobOrderMomentInput } from './schemas'
import type { JobOrder, ShipMoment, WatchBlock, Ymd } from './types'
import { addDaysYmd, daysInMonth, formatYmd, isValidYmd, parseYmd, ymdFromDate } from './ymd'

export const MS_PER_MINUTE = 60_000
export const MS_PER_HOUR = 3_600_000
export const MS_PER_DAY = 86_400_000
export const MINUTES_PER_DAY = 1440
/** The ±14 h range Settings > Time accepts. */
export const MAX_OFFSET_MINUTES = 14 * 60
/** A job due within this long is "due soon". */
export const DUE_SOON_MS = 24 * MS_PER_HOUR

// ---------------------------------------------------------------------------------------------
// Typed input (Postel's law)
// ---------------------------------------------------------------------------------------------

export type TimeParse = { ok: true; minutes: number | null } | { ok: false }

/**
 * A time of day as typed, in minutes from midnight; `minutes: null` for blank (the whole day).
 * Accepts `14:30`, `14.30`, `14h30`, `14:30:00`, `1430`, `930`, `14`, `1430 hrs`, `2pm`, `2:30 pm`, `12 am`.
 * Never guesses: `24:00`, `25:10`, `14:60` and `13 pm` are refused.
 */
export function parseTimeOfDay(raw: string | null | undefined): TimeParse {
  let text = (raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  if (text === '') return { ok: true, minutes: null }
  text = text.replace(/\s*(hrs?|hours|lt)$/, '')
  let period: 'am' | 'pm' | null = null
  const suffix = /\s*(a\.?m\.?|p\.?m\.?|a|p)$/.exec(text)
  if (suffix) {
    period = (suffix[1] ?? '').startsWith('p') ? 'pm' : 'am'
    text = text.slice(0, suffix.index).trim()
  }
  text = text.replace(/\s*h$/, '')
  let hours: number
  let minutes: number
  let m = /^(\d{1,2})\s*[:.h]\s*(\d{2})(?::\d{2})?$/.exec(text)
  if (m) {
    hours = Number(m[1])
    minutes = Number(m[2])
  } else if ((m = /^(\d{3,4})$/.exec(text))) {
    const digits = m[1] ?? ''
    hours = Number(digits.slice(0, -2))
    minutes = Number(digits.slice(-2))
  } else if ((m = /^(\d{1,2})$/.exec(text))) {
    hours = Number(m[1])
    minutes = 0
  } else return { ok: false }
  if (minutes > 59) return { ok: false }
  if (period) {
    if (hours < 1 || hours > 12) return { ok: false }
    hours = (hours % 12) + (period === 'pm' ? 12 : 0)
  }
  if (hours > 23) return { ok: false }
  return { ok: true, minutes: hours * 60 + minutes }
}

/** A typed date as `YYYY-MM-DD`, or null. `2026-12-14`, `14/12/2026`, `14 Dec 2026`, `20261214`, `Dec 14, 2026`. */
export function parseShipDate(raw: string | null | undefined, locale = 'en'): Ymd | null {
  const text = (raw ?? '').trim()
  if (text === '') return null
  if (isValidYmd(text)) return text
  return parseLenientDate(text, locale)
}

/** `14:30` (24 h), minute 0..1439. */
export function formatTimeOfDay(minutes: number): string {
  const m = ((Math.trunc(minutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Given-by text tidied: trimmed, inner runs of spaces collapsed; blank is null. */
export function tidyGivenBy(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim().replace(/\s+/g, ' ')
  return text === '' ? null : text.slice(0, 100)
}

// ---------------------------------------------------------------------------------------------
// Ship moments
// ---------------------------------------------------------------------------------------------

function clampOffset(offset: number): number {
  if (!Number.isFinite(offset)) return 0
  return Math.max(-MAX_OFFSET_MINUTES, Math.min(MAX_OFFSET_MINUTES, Math.trunc(offset)))
}

/** The moment of `date` at `minutes` (null: the whole day) on a ship's clock `offsetMinutes` from UTC. */
export function shipMoment(date: Ymd, minutes: number | null, offsetMinutes: number): ShipMoment | null {
  const p = parseYmd(date)
  if (!p) return null
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes >= MINUTES_PER_DAY)) return null
  const offset = clampOffset(offsetMinutes)
  const ms = Date.UTC(p.year, p.month - 1, p.day) + (minutes ?? 0) * MS_PER_MINUTE - offset * MS_PER_MINUTE
  return { at: new Date(ms).toISOString(), offsetMinutes: offset, hasTime: minutes !== null }
}

/** A stored or typed moment as a `ShipMoment`, or null when the date or time cannot be read. */
export function momentFromInput(input: JobOrderMomentInput, locale = 'en'): ShipMoment | null {
  if ('at' in input) {
    const ms = Date.parse(input.at)
    if (Number.isNaN(ms)) return null
    return { at: new Date(ms).toISOString(), offsetMinutes: clampOffset(input.offsetMinutes), hasTime: input.hasTime }
  }
  const date = parseShipDate(input.date, locale)
  const time = parseTimeOfDay(input.time)
  if (!date || !time.ok) return null
  return shipMoment(date, time.minutes, input.offsetMinutes)
}

export function momentMs(moment: ShipMoment): number {
  return Date.parse(moment.at)
}

/** When a moment is over: its instant, or the end of its day when it has no time. */
export function momentEndMs(moment: ShipMoment): number {
  return momentMs(moment) + (moment.hasTime ? 0 : MS_PER_DAY)
}

export interface LocalParts {
  date: Ymd
  /** Minute of the day, or null for the whole day. */
  minutes: number | null
}

/**
 * The moment on a ship's clock. A timed moment is read at `viewOffset` (default: the offset it was entered
 * at), so the calendar follows the clocks as they are advanced or retarded; a whole day stays the day it
 * was given.
 */
export function localParts(moment: ShipMoment, viewOffset: number = moment.offsetMinutes): LocalParts {
  const offset = moment.hasTime ? clampOffset(viewOffset) : moment.offsetMinutes
  const local = new Date(momentMs(moment) + offset * MS_PER_MINUTE)
  const date = ymdFromDate(local, 'utc')
  if (!moment.hasTime) return { date, minutes: null }
  return { date, minutes: local.getUTCHours() * 60 + local.getUTCMinutes() }
}

/** The ship's date at an instant. */
export function shipDateAt(nowMs: number, offsetMinutes: number): Ymd {
  return ymdFromDate(new Date(nowMs + clampOffset(offsetMinutes) * MS_PER_MINUTE), 'utc')
}

// ---------------------------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------------------------

export type JobOrderHealth = 'done' | 'overdue' | 'due_soon' | 'open'

/** Due passed and not done. */
export function isOverdue(job: Pick<JobOrder, 'status' | 'due'>, nowMs: number): boolean {
  return job.status !== 'done' && nowMs > momentEndMs(job.due)
}

/** Not done, not overdue, and due within `windowMs` (default 24 h). */
export function isDueSoon(job: Pick<JobOrder, 'status' | 'due'>, nowMs: number, windowMs: number = DUE_SOON_MS): boolean {
  if (job.status === 'done' || isOverdue(job, nowMs)) return false
  return momentEndMs(job.due) - nowMs <= windowMs
}

export function jobOrderHealth(job: Pick<JobOrder, 'status' | 'due'>, nowMs: number): JobOrderHealth {
  if (job.status === 'done') return 'done'
  if (isOverdue(job, nowMs)) return 'overdue'
  if (isDueSoon(job, nowMs)) return 'due_soon'
  return 'open'
}

export interface Span {
  unit: 'min' | 'h' | 'd'
  count: number
}

/** A duration as the one unit a placard shows: minutes under 1 h, hours under 1 day, else whole days. */
export function spanOf(ms: number): Span {
  const abs = Math.max(0, Math.abs(ms))
  if (abs < MS_PER_HOUR) return { unit: 'min', count: Math.max(1, Math.floor(abs / MS_PER_MINUTE)) }
  if (abs < MS_PER_DAY) return { unit: 'h', count: Math.floor(abs / MS_PER_HOUR) }
  return { unit: 'd', count: Math.floor(abs / MS_PER_DAY) }
}

/** How long ago the job fell overdue (`null` when it is not overdue). */
export function overdueSpan(job: Pick<JobOrder, 'status' | 'due'>, nowMs: number): Span | null {
  return isOverdue(job, nowMs) ? spanOf(nowMs - momentEndMs(job.due)) : null
}

/** How long until it is due (`null` when done or overdue). */
export function dueInSpan(job: Pick<JobOrder, 'status' | 'due'>, nowMs: number): Span | null {
  if (job.status === 'done' || isOverdue(job, nowMs)) return null
  return spanOf(momentEndMs(job.due) - nowMs)
}

/** Most urgent first: overdue (longest first), then by due moment, then title. */
export function compareByUrgency(a: JobOrder, b: JobOrder, nowMs: number): number {
  const rank = (j: JobOrder): number => ({ overdue: 0, due_soon: 1, open: 2, done: 3 })[jobOrderHealth(j, nowMs)]
  return rank(a) - rank(b) || momentEndMs(a.due) - momentEndMs(b.due) || a.title.localeCompare(b.title)
}

// ---------------------------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------------------------

/**
 * When the reminder fires, or null (none, done, or an unreadable due). A job due on a day without a
 * time takes `notifyHour` on the ship's clock of that day as its due time (the same hour document
 * alerts use).
 */
export function reminderAt(job: Pick<JobOrder, 'reminder' | 'status' | 'due'>, notifyHour: number): Date | null {
  if (job.reminder === 'none' || job.status === 'done') return null
  const base = momentMs(job.due) + (job.due.hasTime ? 0 : Math.max(0, Math.min(23, Math.trunc(notifyHour))) * MS_PER_HOUR)
  if (Number.isNaN(base)) return null
  const lead = job.reminder === 'hour_before' ? MS_PER_HOUR : job.reminder === 'day_before' ? MS_PER_DAY : 0
  return new Date(base - lead)
}

// ---------------------------------------------------------------------------------------------
// Calendar ranges
// ---------------------------------------------------------------------------------------------

/** 1 = Monday … 7 = Sunday (ISO). */
export function isoWeekday(day: Ymd): number {
  const p = parseYmd(day)
  if (!p) return 1
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()
  return dow === 0 ? 7 : dow
}

/** The Monday of the week holding `day` (weeks start on Monday, as on most ships' work lists). */
export function startOfWeek(day: Ymd): Ymd {
  return addDaysYmd(day, 1 - isoWeekday(day)) ?? day
}

export function weekDays(day: Ymd): Ymd[] {
  const monday = startOfWeek(day)
  return Array.from({ length: 7 }, (_, i) => addDaysYmd(monday, i) ?? monday)
}

/** First day of the month holding `day`. */
export function startOfMonth(day: Ymd): Ymd {
  const p = parseYmd(day)
  return p ? formatYmd({ year: p.year, month: p.month, day: 1 }) : day
}

/** The same day of the month `months` away, clamped to the month's length. */
export function shiftMonth(day: Ymd, months: number): Ymd {
  const p = parseYmd(day)
  if (!p) return day
  const total = p.year * 12 + (p.month - 1) + months
  const year = Math.floor(total / 12)
  const month = (((total % 12) + 12) % 12) + 1
  return formatYmd({ year, month, day: Math.min(p.day, daysInMonth(year, month)) })
}

export interface MonthCell {
  day: Ymd
  inMonth: boolean
}

/** The month as whole weeks (Monday first): 4 to 6 rows of 7 cells, days of the next and last month muted. */
export function monthGrid(day: Ymd): MonthCell[][] {
  const first = startOfMonth(day)
  const p = parseYmd(first)
  if (!p) return []
  const last = formatYmd({ year: p.year, month: p.month, day: daysInMonth(p.year, p.month) })
  const weeks: MonthCell[][] = []
  let cursor = startOfWeek(first)
  while (cursor <= last) {
    const week = weekDays(cursor).map((d) => ({ day: d, inMonth: d.slice(0, 7) === first.slice(0, 7) }))
    weeks.push(week)
    cursor = addDaysYmd(cursor, 7) ?? last
  }
  return weeks
}

// ---------------------------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------------------------

export interface AgendaJob {
  kind: 'job'
  job: JobOrder
  health: JobOrderHealth
  /** The due time on today's ship clock (null: by the end of the day). */
  minutes: number | null
  /** The due day on today's ship clock. */
  date: Ymd
}

export interface AgendaWatch {
  kind: 'watch'
  startMin: number
  endMin: number
  /** Being stood now (only on today's date). */
  active: boolean
}

export type AgendaEntry = AgendaJob | AgendaWatch

export interface AgendaDay {
  day: Ymd
  isToday: boolean
  watches: AgendaWatch[]
  jobs: AgendaJob[]
  /** Watches and jobs in time order; whole-day jobs ("by the end of the day") last. */
  entries: AgendaEntry[]
}

export interface Agenda {
  /** Overdue jobs, longest overdue first: pinned above the days, whatever range is shown. */
  overdue: AgendaJob[]
  /** In-progress jobs that are not overdue and not due on a shown day: kept in sight (Zeigarnik). */
  inProgress: AgendaJob[]
  days: AgendaDay[]
}

export interface AgendaInput {
  days: readonly Ymd[]
  jobs: readonly JobOrder[]
  /** The watch schedule's daily blocks (repeated every day). */
  blocks: readonly WatchBlock[]
  nowMs: number
  /** The ship's clock now (settings.time.zoneOffsetMinutes). */
  offsetMinutes: number
  /** false: done jobs are left out of the days. */
  showDone: boolean
}

function toAgendaJob(job: JobOrder, nowMs: number, offset: number): AgendaJob {
  const local = localParts(job.due, offset)
  return { kind: 'job', job, health: jobOrderHealth(job, nowMs), minutes: local.minutes, date: local.date }
}

/** Time order inside a day: by minute (watches before jobs at the same minute), whole-day jobs last. */
function entryKey(entry: AgendaEntry): [number, number] {
  if (entry.kind === 'watch') return [entry.startMin, 0]
  return [entry.minutes ?? MINUTES_PER_DAY, 1]
}

export function buildAgenda({ days, jobs, blocks, nowMs, offsetMinutes, showDone }: AgendaInput): Agenda {
  const today = shipDateAt(nowMs, offsetMinutes)
  const nowMinute = Math.floor((((nowMs + clampOffset(offsetMinutes) * MS_PER_MINUTE) % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY / MS_PER_MINUTE)
  const shown = new Set(days)
  const all = jobs.map((job) => toAgendaJob(job, nowMs, offsetMinutes))
  const overdue = all.filter((e) => e.health === 'overdue').sort((a, b) => momentEndMs(a.job.due) - momentEndMs(b.job.due))
  const inProgress = all
    .filter((e) => e.job.status === 'in_progress' && e.health !== 'overdue' && !shown.has(e.date))
    .sort((a, b) => momentEndMs(a.job.due) - momentEndMs(b.job.due))
  const sorted = sortBlocks(blocks)
  const agendaDays = days.map((day): AgendaDay => {
    const isToday = day === today
    const watches: AgendaWatch[] = sorted.map((b) => ({ kind: 'watch', startMin: b.startMin, endMin: b.endMin, active: isToday && isInBlock(b, nowMinute) }))
    const dayJobs = all
      .filter((e) => e.date === day && e.health !== 'overdue' && (showDone || e.health !== 'done'))
      .sort((a, b) => (a.minutes ?? MINUTES_PER_DAY) - (b.minutes ?? MINUTES_PER_DAY) || a.job.title.localeCompare(b.job.title))
    const entries: AgendaEntry[] = [...watches, ...dayJobs].sort((a, b) => {
      const [ka, ta] = entryKey(a)
      const [kb, tb] = entryKey(b)
      return ka - kb || ta - tb
    })
    return { day, isToday, watches, jobs: dayJobs, entries }
  })
  return { overdue, inProgress, days: agendaDays }
}

export interface DayMarks {
  /** Open jobs due that day (to do or in progress, not overdue). */
  open: number
  overdue: number
  done: number
}

/** What each day of a range holds, for the calendar cells (keyed by ship's date at today's offset). */
export function dayMarks(jobs: readonly JobOrder[], nowMs: number, offsetMinutes: number): Map<Ymd, DayMarks> {
  const marks = new Map<Ymd, DayMarks>()
  for (const job of jobs) {
    const { date } = localParts(job.due, offsetMinutes)
    const mark = marks.get(date) ?? { open: 0, overdue: 0, done: 0 }
    const health = jobOrderHealth(job, nowMs)
    if (health === 'done') mark.done += 1
    else if (health === 'overdue') mark.overdue += 1
    else mark.open += 1
    marks.set(date, mark)
  }
  return marks
}

/**
 * Job orders due on one ship's day in due-time order, whole-day jobs last (Home's "Today's duties").
 * Done ones stay (muted on screen) unless `includeDone` is false.
 */
export function jobsDueOn(jobs: readonly JobOrder[], day: Ymd, nowMs: number, offsetMinutes: number, includeDone = true): AgendaJob[] {
  return jobs
    .map((job) => toAgendaJob(job, nowMs, offsetMinutes))
    .filter((e) => e.date === day && (includeDone || e.health !== 'done'))
    .sort((a, b) => (a.minutes ?? MINUTES_PER_DAY) - (b.minutes ?? MINUTES_PER_DAY) || a.job.title.localeCompare(b.job.title))
}
