/**
 * Hours of rest (pure): the timeline built from the recorded days, and the four checks of STCW Code
 * A-VIII/1 and MLC 2006 Standard A2.3 (owner's plan, section 6.6):
 *
 *  1. `day`: at least 10 h of rest in any 24 h.
 *  2. `week`: at least 77 h of rest in any 7 days.
 *  3. `split`: the 10 h come from no more than two periods, one of at least 6 h.
 *  4. `interval`: no more than 14 h between two periods of rest.
 *
 * How the wording is read (sources and reasons: docs/rest-hours.md):
 * - "Any 24 hours" and "any 7 days" roll: every window that ends inside the checked time counts, not
 *   midnight to midnight.
 * - A break under 1 h is a short break, not rest.
 * - Rule 3 counts 24 h from the start of every period of work and takes the two longest rests in it. More
 *   rests than two are no breach by themselves; they only do not count towards the 10 h.
 * - The exceptions a flag may allow (70 h in 7 days, three periods) are not applied: they need the flag's
 *   approval, so a day that relies on them shows as a breach.
 *
 * Time that nobody recorded is never taken as rest. Each check runs twice, with the unknown time as rest and
 * as work: it is a breach only when even the first fails, met only when even the second passes, and
 * "not enough recorded" between the two.
 *
 * All instants are whole minutes since 1970 (UTC). A day belongs to the ship's clock: it starts at 00:00 at its
 * own zone offset, and ends where the next day starts, so a day on which the clocks change has 23 or 25 h.
 */
import type { WatchBlock, Ymd } from './types'
import { ymdToUtcMs } from './ymd'

export const REST_LIMITS = {
  /** Least rest in any 24 h. */
  day: 600,
  /** Least rest in any 7 days. */
  week: 4620,
  /** One period of rest must be at least this long. */
  longest: 360,
  /** Longest time between two periods of rest. */
  interval: 840,
  /** A break shorter than this is not rest. */
  shortest: 60,
} as const

export const DAY_MIN = 1440
export const WEEK_MIN = 7 * DAY_MIN
/** The grid's step: half an hour, as on the usual record form. */
export const REST_STEP = 30
/** A clock change of more than this between two days is not a clock change (a missing or repeated date). */
export const MAX_CLOCK_CHANGE = 180
/** The longest day the record keeps: 24 h and the largest clock change. */
export const MAX_DAY_LENGTH = DAY_MIN + MAX_CLOCK_CHANGE

export const REST_RULES = ['day', 'week', 'split', 'interval'] as const
export type RestRule = (typeof REST_RULES)[number]

/** Work in minutes from the start of the day; the rest of the day is rest. */
export type WorkBlock = WatchBlock

export interface RestRecord {
  day: Ymd
  offsetMinutes: number
  /** null: the stored record cannot be read, so the day counts as not recorded. */
  work: readonly WorkBlock[] | null
}

// ---------------------------------------------------------------------------
// Editing one day
// ---------------------------------------------------------------------------

/** Sorted, merged, whole minutes, cut to the day's length; empty and reversed blocks are dropped. */
export function normaliseWork(blocks: readonly WorkBlock[], length: number = MAX_DAY_LENGTH): WorkBlock[] {
  const clean = blocks
    .map((b) => ({ startMin: Math.max(0, Math.round(b.startMin)), endMin: Math.min(length, Math.round(b.endMin)) }))
    .filter((b) => Number.isFinite(b.startMin) && Number.isFinite(b.endMin) && b.endMin > b.startMin)
    .sort((a, b) => a.startMin - b.startMin)
  const out: WorkBlock[] = []
  for (const block of clean) {
    const last = out[out.length - 1]
    if (last && block.startMin <= last.endMin) last.endMin = Math.max(last.endMin, block.endMin)
    else out.push({ ...block })
  }
  return out
}

/** Marks a span as work or rest. */
export function paintWork(blocks: readonly WorkBlock[], from: number, to: number, state: 'work' | 'rest', length: number = MAX_DAY_LENGTH): WorkBlock[] {
  const start = Math.min(from, to)
  const end = Math.max(from, to)
  if (state === 'work') return normaliseWork([...blocks, { startMin: start, endMin: end }], length)
  const kept: WorkBlock[] = []
  for (const b of normaliseWork(blocks, length)) {
    if (b.startMin < start) kept.push({ startMin: b.startMin, endMin: Math.min(b.endMin, start) })
    if (b.endMin > end) kept.push({ startMin: Math.max(b.startMin, end), endMin: b.endMin })
  }
  return normaliseWork(kept, length)
}

/** True when the whole step starting at `minute` is work. */
export function isWorkAt(blocks: readonly WorkBlock[], minute: number): boolean {
  return blocks.some((b) => minute >= b.startMin && minute < b.endMin)
}

export function sumWork(blocks: readonly WorkBlock[]): number {
  return blocks.reduce((sum, b) => sum + (b.endMin - b.startMin), 0)
}

// ---------------------------------------------------------------------------
// The timeline
// ---------------------------------------------------------------------------

export type RestState = 'rest' | 'work' | 'unknown'

export interface Segment {
  start: number
  end: number
  state: RestState
}

/** 00:00 of a ship's day as an absolute minute; null for a date that does not exist. */
export function dayStart(day: Ymd, offsetMinutes: number): number | null {
  const ms = ymdToUtcMs(day)
  return ms === null ? null : ms / 60_000 - offsetMinutes
}

export interface PlacedDay<T extends RestRecord = RestRecord> {
  source: T
  start: number
  end: number
}

/**
 * The recorded days in time order, each ending where the next one starts when the clocks changed between
 * them (23 or 25 h days). Two days that overlap for any other reason both keep their 24 h.
 */
export function placeDays<T extends RestRecord>(days: readonly T[]): PlacedDay<T>[] {
  const placed: PlacedDay<T>[] = []
  for (const source of days) {
    const start = dayStart(source.day, source.offsetMinutes)
    if (start !== null) placed.push({ source, start, end: start + DAY_MIN })
  }
  placed.sort((a, b) => a.start - b.start)
  for (let i = 0; i + 1 < placed.length; i++) {
    const day = placed[i]!
    const change = placed[i + 1]!.start - day.end
    if (change !== 0 && Math.abs(change) <= MAX_CLOCK_CHANGE) day.end += change
  }
  return placed
}

export interface TimelineInput {
  days: readonly RestRecord[]
  /** The time that matters, in absolute minutes; everything not recorded in it is unknown. */
  from: number
  to: number
  /** Now: before it only records count, after it the plan fills what is not recorded. */
  now: number
  /** The daily watches (minutes from 00:00) at the ship's clock, for the time after `now`. */
  plan?: { blocks: readonly WatchBlock[]; offsetMinutes: number } | null
}

/** Pushes a segment, joining it to the last one when the state is the same. */
function push(out: Segment[], start: number, end: number, state: RestState): void {
  if (end <= start) return
  const last = out[out.length - 1]
  if (last && last.end === start && last.state === state) last.end = end
  else out.push({ start, end, state })
}

/** Rest, work and unknown time from `from` to `to`, without gaps. */
export function buildTimeline({ days, from, to, now, plan }: TimelineInput): Segment[] {
  const known: Segment[] = []
  for (const { source, start, end } of placeDays(days)) {
    if (source.work === null) continue
    let at = start
    for (const b of normaliseWork(source.work, end - start)) {
      push(known, at, start + b.startMin, 'rest')
      push(known, start + b.startMin, start + b.endMin, 'work')
      at = start + b.endMin
    }
    push(known, at, end, 'rest')
  }
  // Where two records overlap, work wins: the record never gains rest from an overlap.
  const edges = new Set<number>([from, to])
  for (const s of known) {
    if (s.start > from && s.start < to) edges.add(s.start)
    if (s.end > from && s.end < to) edges.add(s.end)
  }
  if (now > from && now < to) edges.add(now)
  const planned: Segment[] = []
  if (plan) {
    const first = Math.floor((Math.max(now, from) + plan.offsetMinutes) / DAY_MIN)
    const last = Math.floor((to + plan.offsetMinutes) / DAY_MIN)
    for (let day = first; day <= last; day++) {
      for (const b of normaliseWork(plan.blocks, DAY_MIN)) {
        const start = Math.max(now, day * DAY_MIN - plan.offsetMinutes + b.startMin)
        const end = day * DAY_MIN - plan.offsetMinutes + b.endMin
        if (end <= start) continue
        planned.push({ start, end, state: 'work' })
        if (start > from && start < to) edges.add(start)
        if (end > from && end < to) edges.add(end)
      }
    }
  }
  const at = (list: readonly Segment[], t: number, state: RestState): boolean => list.some((s) => s.state === state && t >= s.start && t < s.end)
  const sorted = [...edges].sort((a, b) => a - b)
  const out: Segment[] = []
  for (let i = 0; i + 1 < sorted.length; i++) {
    const start = sorted[i]!
    const end = sorted[i + 1]!
    let state: RestState = at(known, start, 'work') ? 'work' : at(known, start, 'rest') ? 'rest' : 'unknown'
    if (state === 'unknown' && plan && start >= now) state = at(planned, start, 'work') ? 'work' : 'rest'
    push(out, start, end, state)
  }
  return out
}

// ---------------------------------------------------------------------------
// Rest and work only: the timeline a rule is checked on
// ---------------------------------------------------------------------------

interface Span {
  start: number
  end: number
}

/** Periods of rest that count (1 h or more) and the stretches of work between them. */
interface Track {
  from: number
  to: number
  rests: Span[]
  works: Span[]
  /** Rest that counts between `from` and `t`. */
  restBefore: (t: number) => number
}

function makeTrack(segments: readonly Segment[], restWhen: (s: Segment) => boolean): Track {
  const joined: Segment[] = []
  for (const s of segments) push(joined, s.start, s.end, restWhen(s) ? 'rest' : 'work')
  const cleaned: Segment[] = []
  // A rest cut off by the edge of what we look at may be longer than it seems: only inner ones are judged.
  joined.forEach((s, i) => {
    const inner = i > 0 && i < joined.length - 1
    push(cleaned, s.start, s.end, s.state === 'rest' && inner && s.end - s.start < REST_LIMITS.shortest ? 'work' : s.state)
  })
  const rests = cleaned.filter((s) => s.state === 'rest').map(({ start, end }) => ({ start, end }))
  const works = cleaned.filter((s) => s.state === 'work').map(({ start, end }) => ({ start, end }))
  const from = cleaned[0]?.start ?? 0
  const to = cleaned[cleaned.length - 1]?.end ?? 0
  const sums: number[] = []
  rests.reduce((sum, r, i) => {
    sums[i] = sum
    return sum + (r.end - r.start)
  }, 0)
  const restBefore = (t: number): number => {
    let lo = 0
    let hi = rests.length - 1
    let found = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (rests[mid]!.start < t) {
        found = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    if (found < 0) return 0
    const r = rests[found]!
    return sums[found]! + Math.min(t, r.end) - r.start
  }
  return { from, to, rests, works, restBefore }
}

export type RuleState = 'ok' | 'breach' | 'incomplete'

export interface RuleResult {
  rule: RestRule
  state: RuleState
  /**
   * The figure that decides, in minutes: least rest in a window (`day`, `week`), the two longest rests of the
   * worst 24 h together (`split`), or the longest time without rest (`interval`). null: not enough recorded.
   */
  value: number | null
  /** `split` only: the longest of those rests. */
  longest: number | null
  /** The window the figure belongs to. */
  from: number | null
  to: number | null
  /** The first minute at which the rule is broken; null when it is not. */
  at: number | null
}

interface Finding {
  value: number
  longest: number | null
  from: number
  to: number
  /** null: the rule is met. */
  at: number | null
}

/**
 * Least rest in any window of `length` that ends from `a` to `b`.
 *
 * A shortfall left from before `a` that only shrinks until it is made good belongs to the time before, so the
 * day after a breach is not marked for it. If it is not made good by `b`, or grows, this span is short too.
 * `madeGood` is the minute it ends; the strict reading takes it from the best one (`skipTo`), so time that is
 * only unknown is never excused this way.
 */
function rolling(track: Track, a: number, b: number, length: number, limit: number, skipTo?: number | null): Finding & { madeGood: number | null } {
  const total = (t: number): number => track.restBefore(t) - track.restBefore(t - length)
  const points = new Set<number>([a, b])
  for (const s of [...track.rests, ...track.works]) {
    for (const p of [s.start, s.end, s.start + length, s.end + length]) if (p > a && p < b) points.add(p)
  }
  let totals = [...points].sort((x, y) => x - y).map((t) => ({ t, value: total(t) }))
  let madeGood = skipTo ?? null
  if (skipTo === undefined && totals[0]!.value < limit) {
    let i = 1
    while (i < totals.length && totals[i]!.value < limit && totals[i]!.value >= totals[i - 1]!.value) i++
    // The total rises by a minute per minute at most, and only in straight lines between the points.
    if (i < totals.length && totals[i]!.value >= limit) madeGood = totals[i - 1]!.t + (limit - totals[i - 1]!.value)
  }
  if (madeGood !== null) {
    const from = madeGood
    totals = [{ t: from, value: total(from) }, ...totals.filter((p) => p.t > from)]
  }
  let worst = totals[0]!
  let at: number | null = null
  for (let i = 1; i < totals.length; i++) {
    const { t, value } = totals[i]!
    if (value < worst.value) worst = { t, value }
    if (at === null && value < limit) {
      // Between two points the total falls by a minute per minute, so the crossing is exact.
      const previous = totals[i - 1]!
      at = previous.value >= limit ? previous.t + (previous.value - limit) : previous.t
    }
  }
  return { value: worst.value, longest: null, from: worst.t - length, to: worst.t, at, madeGood }
}

/**
 * The two longest rests in the 24 h from every start of work that belongs to [a, b). A window that is met belongs
 * to the time its work starts; a broken one to the minute it can no longer be put right, so the breach is on the day
 * it happened and not on the day before, when the work only began.
 */
function splits(track: Track, starts: readonly number[], a: number, b: number): Finding[] {
  const found: Finding[] = []
  for (const start of starts) {
    if (start < a - DAY_MIN || start >= b) continue
    const end = start + DAY_MIN
    const lengths = track.rests
      .filter((r) => r.end > start && r.start < end)
      .map((r) => Math.min(r.end, end) - Math.max(r.start, start))
      .sort((x, y) => y - x)
    const longest = lengths[0] ?? 0
    const value = longest + (lengths[1] ?? 0)
    const met = value >= REST_LIMITS.day && longest >= REST_LIMITS.longest
    const finding: Finding = { value, longest, from: start, to: end, at: met ? null : splitDeadline(track, start) }
    const belongs = finding.at ?? start
    if (belongs >= a && belongs < b) found.push(finding)
  }
  return found
}

function worstSplit(track: Track, starts: readonly number[], a: number, b: number): Finding | null {
  return splits(track, starts, a, b).reduce<Finding | null>((worst, f) => (worst === null || rank(f) < rank(worst) ? f : worst), null)
}

/** A broken window before a met one, then the least rest. */
function rank(f: Finding): number {
  return (f.at === null ? DAY_MIN * 10 : 0) + f.value + Math.min(f.longest ?? 0, REST_LIMITS.longest)
}

/** The rest still needed at the end of a 24 h window, given the longest rest already taken in it. */
function finalRestNeeded(longestTaken: number): number {
  if (longestTaken >= REST_LIMITS.longest) return Math.max(REST_LIMITS.shortest, REST_LIMITS.day - longestTaken)
  return Math.max(REST_LIMITS.day - longestTaken, REST_LIMITS.longest)
}

/** The first minute from which no later rest can still make the 24 h from `start` good. */
function splitDeadline(track: Track, start: number): number {
  const end = start + DAY_MIN
  const taken: number[] = []
  for (const work of track.works) {
    if (work.end <= start || work.start >= end) continue
    taken.length = 0
    for (const r of track.rests) if (r.start >= start && r.end <= work.start) taken.push(r.end - r.start)
    taken.sort((x, y) => y - x)
    const longest = taken[0] ?? 0
    if (longest >= REST_LIMITS.longest && longest + (taken[1] ?? 0) >= REST_LIMITS.day) return end
    const deadline = Math.max(end - finalRestNeeded(longest), work.start, start)
    if (work.end > deadline) return deadline
  }
  return end
}

/** The longest time without rest, up to any moment in (a, b]. */
function interval(track: Track, a: number, b: number): Finding {
  let worst: Finding = { value: 0, longest: null, from: a, to: b, at: null }
  for (const w of track.works) {
    if (w.end <= a || w.start >= b) continue
    const to = Math.min(w.end, b)
    const value = to - w.start
    const at = value > REST_LIMITS.interval ? Math.max(w.start + REST_LIMITS.interval, a) : null
    if (value > worst.value) worst = { value, longest: null, from: w.start, to, at }
  }
  return worst
}

/** Joins the two readings of the unknown time into one result. */
function join(rule: RestRule, best: Finding | null, strict: Finding | null): RuleResult {
  if (best === null || strict === null) return { rule, state: 'ok', value: null, longest: null, from: null, to: null, at: null }
  if (best.at !== null) return { rule, state: 'breach', value: best.value, longest: best.longest, from: best.from, to: best.to, at: best.at }
  if (strict.at !== null) return { rule, state: 'incomplete', value: null, longest: null, from: null, to: null, at: null }
  return { rule, state: 'ok', value: strict.value, longest: strict.longest, from: strict.from, to: strict.to, at: null }
}

export type RestChecks = Record<RestRule, RuleResult>

/**
 * A timeline ready for checks. Unknown time after `now` is always open: it can still be rested, so it never
 * makes a check "not enough recorded".
 */
export interface RestTimeline {
  segments: readonly Segment[]
  now: number
  best: Track
  strict: Track
}

export function prepareTimeline(input: TimelineInput): RestTimeline {
  const segments = buildTimeline(input)
  // Cut the unknown time at now, so its two halves can be read differently.
  const cut: Segment[] = []
  for (const s of segments) {
    if (s.state === 'unknown' && s.start < input.now && s.end > input.now) {
      cut.push({ ...s, end: input.now }, { ...s, start: input.now })
    } else cut.push(s)
  }
  return {
    segments,
    now: input.now,
    best: makeTrack(cut, (s) => s.state !== 'work'),
    strict: makeTrack(cut, (s) => s.state === 'rest' || (s.state === 'unknown' && s.start >= input.now)),
  }
}

/** The four rules over the time from `a` to `b` (a ship's day, or any other span inside the timeline). */
export function checkSpan(timeline: RestTimeline, a: number, b: number): RestChecks {
  const { best, strict } = timeline
  const starts = best.works.map((w) => w.start)
  const window = (rule: 'day' | 'week', length: number): RuleResult => {
    const loose = rolling(best, a, b, length, REST_LIMITS[rule])
    return join(rule, loose, rolling(strict, a, b, length, REST_LIMITS[rule], loose.madeGood))
  }
  return {
    day: window('day', DAY_MIN),
    week: window('week', WEEK_MIN),
    split: join('split', worstSplit(best, starts, a, b), worstSplit(strict, starts, a, b)),
    interval: join('interval', interval(best, a, b), interval(strict, a, b)),
  }
}

/** Rest (periods of 1 h or more) and unknown time between two instants. */
export function restBetween(timeline: RestTimeline, a: number, b: number): { rest: number; unknown: number } {
  const unknown = timeline.segments.reduce((sum, s) => (s.state === 'unknown' ? sum + Math.max(0, Math.min(b, s.end) - Math.max(a, s.start)) : sum), 0)
  return { rest: Math.max(0, timeline.strict.restBefore(b) - timeline.strict.restBefore(a)), unknown }
}

/** 'none': nothing recorded. 'forecast': a breach that has not happened yet (the plan leads to it). */
export type RestDayState = 'none' | 'ok' | 'incomplete' | 'forecast' | 'breach'

export function stateOfChecks(checks: RestChecks, now: number): Exclude<RestDayState, 'none'> {
  const all = REST_RULES.map((rule) => checks[rule])
  if (all.some((r) => r.state === 'breach' && (r.at ?? 0) <= now)) return 'breach'
  if (all.some((r) => r.state === 'breach')) return 'forecast'
  return all.some((r) => r.state === 'incomplete') ? 'incomplete' : 'ok'
}

// ---------------------------------------------------------------------------
// Before a breach
// ---------------------------------------------------------------------------

export interface FirstBreach {
  rule: RestRule
  at: number
}

/** The first breach after `now` in the next `minutes`, if the plan is followed; null when there is none. */
export function firstBreachAhead(timeline: RestTimeline, minutes: number = WEEK_MIN): FirstBreach | null {
  const { now, best } = timeline
  const checks = checkSpan(timeline, now, now + minutes)
  const found: FirstBreach[] = []
  for (const rule of REST_RULES) {
    // Of the two-rest breaches the check names the worst; here the first one counts.
    const times = rule === 'split' ? splits(best, best.works.map((w) => w.start), now, now + minutes).map((f) => f.at) : [checks[rule].at]
    for (const at of times) if (at !== null && at > now) found.push({ rule, at })
  }
  return found.sort((x, y) => x.at - y.at)[0] ?? null
}

export type StopWorkBy =
  /** The last 24 h are not all recorded: no time can be given. */
  | { state: 'unknown' }
  /** A limit is broken already: rest now. */
  | { state: 'breached'; rule: RestRule }
  /** Working on from now, rest must start by `at` at the latest (it can be now). `weekKnown`: the 7 days are all recorded. */
  | { state: 'ok'; at: number; rule: RestRule; weekKnown: boolean }

/**
 * The latest time to stop work, for an officer who works from now without a rest: the first minute at which one
 * of the four rules would break. The plan is left out on purpose.
 */
export function stopWorkBy(days: readonly RestRecord[], now: number): StopWorkBy {
  const past = buildTimeline({ days, from: now - WEEK_MIN - 2 * DAY_MIN, to: now, now })
  const known = (since: number): boolean => !past.some((s) => s.state === 'unknown' && s.end > since)
  if (!known(now - DAY_MIN)) return { state: 'unknown' }
  const segments = past.map((s) => ({ ...s }))
  push(segments, now, now + DAY_MIN, 'work')
  // A rest that has lasted under 1 h so far is still a short break: work goes on from before it.
  const track = makeTrack(segments, (s) => s.state !== 'work')
  const limits: FirstBreach[] = []
  const windows = [
    { rule: 'day', length: DAY_MIN, limit: REST_LIMITS.day },
    { rule: 'week', length: WEEK_MIN, limit: REST_LIMITS.week },
  ] as const
  for (const { rule, length, limit } of windows) {
    if (track.restBefore(now) - track.restBefore(now - length) < limit) return { state: 'breached', rule }
    const { at } = rolling(track, now, now + DAY_MIN, length, limit)
    if (at !== null) limits.push({ rule, at })
  }
  const running = track.works[track.works.length - 1]
  if (running) limits.push({ rule: 'interval', at: running.start + REST_LIMITS.interval })
  const starts = track.works.map((w) => w.start).filter((start) => start > now - DAY_MIN && start <= now)
  for (const { at } of splits(track, starts, now - DAY_MIN, now + DAY_MIN + 1)) if (at !== null) limits.push({ rule: 'split', at })
  const first = limits.sort((x, y) => x.at - y.at)[0]
  if (!first) return { state: 'unknown' }
  if (first.at < now) return { state: 'breached', rule: first.rule }
  return { state: 'ok', at: first.at, rule: first.rule, weekKnown: known(now - WEEK_MIN) }
}

// ---------------------------------------------------------------------------
// A month of the record
// ---------------------------------------------------------------------------

export interface CheckedDay<T extends RestRecord = RestRecord> {
  source: T
  start: number
  end: number
  /** Length of the ship's day in minutes: 1440, or 1380 / 1500 when the clocks changed. */
  length: number
  /** Rest and work in this day; rest leaves out breaks under 1 h. */
  rest: number
  work: number
  /** The rests that count, in minutes from the start of the day. */
  rests: WorkBlock[]
  checks: RestChecks | null
  state: RestDayState
}

/** Checks every recorded day given, with the days around them as context. */
export function checkDays<T extends RestRecord>(days: readonly T[], now: number, plan?: TimelineInput['plan']): CheckedDay<T>[] {
  const placed = placeDays(days)
  const first = placed[0]
  const last = placed[placed.length - 1]
  if (!first || !last) return []
  const timeline = prepareTimeline({ days, from: first.start - WEEK_MIN - DAY_MIN, to: Math.max(last.end, now) + 2 * DAY_MIN, now, plan })
  return placed.map(({ source, start, end }) => {
    const length = end - start
    if (source.work === null) return { source, start, end, length, rest: 0, work: 0, rests: [], checks: null, state: 'none' as const }
    const checks = checkSpan(timeline, start, end)
    const { rest } = restBetween(timeline, start, end)
    const rests = timeline.strict.rests.filter((r) => r.end > start && r.start < end).map((r) => ({ startMin: Math.max(r.start, start) - start, endMin: Math.min(r.end, end) - start }))
    return { source, start, end, length, rest, work: length - rest, rests, checks, state: stateOfChecks(checks, now) }
  })
}
