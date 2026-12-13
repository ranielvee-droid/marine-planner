/**
 * Pure Dashboard decisions (no React, no database): contract countdown, backup age status,
 * watch blocks and the live clocks. Everything takes "now" / "today" as an argument so the
 * tests can pin the clock.
 */
import type { StatusKind } from '@/domain/status'
import type { ShipAssignment, WatchBlock, Ymd } from '@/domain/types'
import { diffDaysYmd } from '@/domain/ymd'
import { daysBetweenYmd, formatZoneOffset } from '@/lib/dates'

export const MINUTES_PER_DAY = 1440
const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 3_600_000

// ---------------------------------------------------------------------------------------------
// Contract countdown
// ---------------------------------------------------------------------------------------------

/** Within this many days of the planned sign-off the contract card turns amber. */
export const CONTRACT_DUE_DAYS = 30

export interface ContractSummary {
  /** Days from today to the planned sign-off; negative when it has passed; null when unknown. */
  daysRemaining: number | null
  /** Contract length in days (sign-on to planned sign-off), or null. */
  totalDays: number | null
  /** Days served so far, clamped to 0..totalDays, or null. */
  elapsedDays: number | null
  /** 0..1, or null when the length is unknown. */
  progress: number | null
  /**
   * Day of the contract counted inclusively, the way Me > Sea service and discharge books count:
   * the sign-on day is day 1. Capped at `totalDays` when the length is known; null before sign-on
   * or without a sign-on date.
   */
  contractDay: number | null
  status: StatusKind
}

/** Inclusive day number of `today` in a span starting `signOn` (sign-on day = 1), or null. */
export function inclusiveDay(signOn: Ymd | null | undefined, today: Ymd): number | null {
  if (!signOn) return null
  const between = daysBetweenYmd(signOn, today)
  return between === null || between < 0 ? null : between + 1
}

export function contractSummary(assignment: Pick<ShipAssignment, 'signOnDate' | 'plannedSignOffDate'>, today: Ymd): ContractSummary {
  const daysRemaining = assignment.plannedSignOffDate ? diffDaysYmd(assignment.plannedSignOffDate, today) : null
  const total =
    assignment.signOnDate && assignment.plannedSignOffDate ? diffDaysYmd(assignment.plannedSignOffDate, assignment.signOnDate) : null
  const totalDays = total !== null && total > 0 ? total : null
  const served = assignment.signOnDate ? diffDaysYmd(today, assignment.signOnDate) : null
  const elapsedDays = totalDays !== null && served !== null ? Math.min(totalDays, Math.max(0, served)) : null
  const progress = totalDays !== null && elapsedDays !== null ? elapsedDays / totalDays : null
  const day = inclusiveDay(assignment.signOnDate, today)
  const contractDay = day === null ? null : totalDays !== null ? Math.min(day, totalDays) : day
  let status: StatusKind = 'neutral'
  if (daysRemaining !== null) status = daysRemaining < 0 ? 'overdue' : daysRemaining <= CONTRACT_DUE_DAYS ? 'due' : 'ok'
  return { daysRemaining, totalDays, elapsedDays, progress, contractDay, status }
}

// ---------------------------------------------------------------------------------------------
// Backup age
// ---------------------------------------------------------------------------------------------

export const BACKUP_DUE_AFTER_MS = 24 * MS_PER_HOUR

export type BackupAge = { kind: 'never' } | { kind: 'ok' | 'due'; ageMs: number }

/** Never backed up → overdue; 24 h or older (or a clock that went backwards) → due; else ok. */
export function backupAge(lastIso: string | null | undefined, nowIso: string): BackupAge {
  const last = lastIso ? Date.parse(lastIso) : NaN
  const now = Date.parse(nowIso)
  if (Number.isNaN(last)) return { kind: 'never' }
  if (Number.isNaN(now)) return { kind: 'due', ageMs: 0 }
  const ageMs = now - last
  if (ageMs < 0) return { kind: 'due', ageMs: 0 }
  return { kind: ageMs >= BACKUP_DUE_AFTER_MS ? 'due' : 'ok', ageMs }
}

export function backupStatusKind(age: BackupAge): StatusKind {
  return age.kind === 'never' ? 'overdue' : age.kind
}

// ---------------------------------------------------------------------------------------------
// Clocks and watches
// ---------------------------------------------------------------------------------------------

/** Minute of the day (0..1439) at a UTC offset. */
export function minuteOfDay(nowMs: number, zoneOffsetMinutes: number): number {
  const shifted = Math.floor(nowMs / MS_PER_MINUTE) + Math.trunc(zoneOffsetMinutes || 0)
  return ((shifted % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
}

/**
 * True when `minute` falls in the block. Blocks are half-open (`endMin` exclusive). A block whose
 * end is not after its start runs across midnight (e.g. 22:00 to 02:00).
 */
export function isInBlock(block: WatchBlock, minute: number): boolean {
  const end = block.endMin
  if (end > block.startMin) return minute >= block.startMin && minute < end
  return minute >= block.startMin || minute < end
}

/** The index of the block being stood now, or -1. */
export function activeBlockIndex(blocks: readonly WatchBlock[], minute: number): number {
  return blocks.findIndex((b) => isInBlock(b, minute))
}

/** Blocks sorted by start time (stable for display). */
export function sortBlocks(blocks: readonly WatchBlock[]): WatchBlock[] {
  return [...blocks].sort((a, b) => a.startMin - b.startMin)
}

/**
 * Minutes until the next watch starts (0 is never returned: a watch in progress is "now").
 * Wraps to tomorrow. Null when there are no blocks.
 */
export function minutesToNextWatch(blocks: readonly WatchBlock[], minute: number): { index: number; minutes: number } | null {
  let best: { index: number; minutes: number } | null = null
  blocks.forEach((b, index) => {
    let delta = (b.startMin - minute + MINUTES_PER_DAY) % MINUTES_PER_DAY
    if (delta === 0) delta = MINUTES_PER_DAY
    if (!best || delta < best.minutes) best = { index, minutes: delta }
  })
  return best
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/** `04:00`; minute 1440 prints as `24:00` (the end of a watch at midnight). */
export function formatMinute(minute: number): string {
  const m = Math.max(0, Math.min(MINUTES_PER_DAY, Math.trunc(minute)))
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`
}

export interface ClockReading {
  /** `14:05` (24 h) or `2:05` (12 h). */
  time: string
  /** `am` / `pm` in 12-hour mode, else undefined. */
  period?: 'am' | 'pm'
}

/** Wall-clock time at a UTC offset. */
export function readClock(nowMs: number, zoneOffsetMinutes: number, use24h = true): ClockReading {
  const minute = minuteOfDay(nowMs, zoneOffsetMinutes)
  const hours = Math.floor(minute / 60)
  const minutes = minute % 60
  if (use24h) return { time: `${pad2(hours)}:${pad2(minutes)}` }
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return { time: `${hour12}:${pad2(minutes)}`, period: hours < 12 ? 'am' : 'pm' }
}

/** `3 h 20 min` parts for "next watch in …". */
export function splitMinutes(total: number): { hours: number; minutes: number } {
  const t = Math.max(0, Math.trunc(total))
  return { hours: Math.floor(t / 60), minutes: t % 60 }
}

// ---------------------------------------------------------------------------------------------
// Ship time quick change
// ---------------------------------------------------------------------------------------------

/** Ship time is kept within ±14 h of UTC (the same range Settings > Time accepts). */
export const MAX_OFFSET_MINUTES = 14 * 60

/** `UTC+08:00` / `UTC−03:30`: the typographic minus (U+2212) for display. */
export function displayOffset(minutes: number): string {
  return formatZoneOffset(minutes).replace('-', '−')
}

/** The offset after one retard (negative step) or advance (positive step), or null past the limit. */
export function stepOffset(current: number, step: number): number | null {
  const next = current + step
  return Math.abs(next) > MAX_OFFSET_MINUTES ? null : next
}
