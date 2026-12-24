/**
 * Two ships that meet (COLREGs Part B): which Rule applies, who gives way, and what a manoeuvre does. Teaching
 * geometry on a flat sea: positions in nautical miles (x east, y north), courses in degrees, speeds in knots, time in
 * minutes. The own ship starts at (0, 0) and heads north.
 *
 * The Rules give no figures for "nearly ahead", "risk of collision" or "a safe distance". The limits below are the
 * app's own, only for its drawings, and the screens say so.
 */
import { norm180 } from './vessels'

/** Head-on: each sees the other within this many degrees of right ahead. */
export const NEARLY_AHEAD = 6
/** More than 22.5° abaft the beam (Rule 13). */
export const OVERTAKING_FROM = 112.5
/** Passing closer than this counts as a risk of collision in the drawings; also the distance a manoeuvre aims for. */
export const SAFE_MILES = 1
/** Closer than this the drawing calls it a collision. */
export const COLLISION_MILES = 0.08

/** Turning speed of the drawn ships, degrees a minute. */
const TURN_RATE = 40
/** Minutes between two samples of a run. */
export const STEP = 1 / 12
const MAX_MINUTES = 45

export interface ShipState {
  x: number
  y: number
  course: number
  speed: number
}

const rad = (deg: number): number => (deg * Math.PI) / 180
const deg = (r: number): number => (r * 180) / Math.PI
export const norm360 = (a: number): number => ((a % 360) + 360) % 360

/** True bearing from one point to another. */
export const bearingTo = (from: { x: number; y: number }, to: { x: number; y: number }): number => norm360(deg(Math.atan2(to.x - from.x, to.y - from.y)))
export const rangeTo = (from: { x: number; y: number }, to: { x: number; y: number }): number => Math.hypot(to.x - from.x, to.y - from.y)

/** Miles a minute, east and north. */
const velocity = (s: Pick<ShipState, 'course' | 'speed'>): { x: number; y: number } => ({ x: (Math.sin(rad(s.course)) * s.speed) / 60, y: (Math.cos(rad(s.course)) * s.speed) / 60 })

export interface Approach {
  /** Closest point of approach, miles. */
  cpa: number
  /** Minutes until then; 0 when the range is not closing. */
  tcpa: number
  closing: boolean
}

export function approach(a: ShipState, b: ShipState): Approach {
  const va = velocity(a)
  const vb = velocity(b)
  const r = { x: b.x - a.x, y: b.y - a.y }
  const v = { x: vb.x - va.x, y: vb.y - va.y }
  const speed2 = v.x * v.x + v.y * v.y
  const range = Math.hypot(r.x, r.y)
  if (speed2 < 1e-9) return { cpa: range, tcpa: 0, closing: false }
  const t = -(r.x * v.x + r.y * v.y) / speed2
  if (t <= 0) return { cpa: range, tcpa: 0, closing: false }
  return { cpa: Math.hypot(r.x + v.x * t, r.y + v.y * t), tcpa: t, closing: true }
}

export type EncounterKind = 'headOn' | 'crossing' | 'overtaking' | 'overtaken'
/** The own ship's part. `both`: head-on, where each of them turns. */
export type Role = 'giveWay' | 'standOn' | 'both' | 'none'

export interface Situation extends Approach {
  /** Where the other ship bears from the own ship's head (−180 to 180, starboard positive). */
  bearing: number
  /** Where the own ship bears from the other ship's head: the side of her that is seen. */
  aspect: number
  range: number
  kind: EncounterKind
  risk: boolean
  role: Role
  rule: 13 | 14 | 15
}

/** Two power-driven vessels in sight of one another. */
export function situation(own: ShipState, other: ShipState): Situation {
  const bearing = norm180(bearingTo(own, other) - own.course)
  const aspect = norm180(bearingTo(other, own) - other.course)
  const near = approach(own, other)
  const risk = near.closing && near.cpa < SAFE_MILES
  // In a crossing the ship that sees the other's port side (red) has her on her own starboard side: she gives way.
  // One of the two angles may be nothing; the larger one then tells.
  const seesRed = (Math.abs(aspect) >= Math.abs(bearing) ? aspect : -bearing) < 0
  const kind: EncounterKind =
    Math.abs(aspect) > OVERTAKING_FROM && own.speed > 0
      ? 'overtaking'
      : Math.abs(bearing) > OVERTAKING_FROM
        ? 'overtaken'
        : (Math.abs(bearing) <= NEARLY_AHEAD && Math.abs(aspect) <= NEARLY_AHEAD) || bearing * aspect > 0
          ? // Also when each has the other on the same side, port to port or starboard to starboard: then neither crosses
            // the other's bow, and a doubt whether it is head-on counts as head-on (Rule 14).
            'headOn'
          : 'crossing'
  const role: Role = !risk ? 'none' : kind === 'headOn' ? 'both' : kind === 'overtaking' ? 'giveWay' : kind === 'overtaken' ? 'standOn' : seesRed ? 'giveWay' : 'standOn'
  return { bearing, aspect, range: rangeTo(own, other), ...near, kind, risk, role, rule: kind === 'headOn' ? 14 : kind === 'crossing' ? 15 : 13 }
}

/**
 * The course that keeps the other ship on a steady bearing with a closing range; null if her speed cannot do it.
 * A slower ship ahead has two: towards us, and with `away` going the same way as we do, to be overtaken.
 */
export function collisionCourse(own: Pick<ShipState, 'course' | 'speed'>, bearing: number, speed: number, away = false): number | null {
  const b = rad(bearing)
  const inside = speed * speed - (own.speed * Math.sin(b)) ** 2
  if (inside < 0) return null
  const closing = own.speed * Math.cos(b) + (away ? -1 : 1) * Math.sqrt(inside)
  if (closing <= 0.5) return null
  const x = -closing * Math.sin(b)
  const y = own.speed - closing * Math.cos(b)
  return norm360(own.course + deg(Math.atan2(x, y)))
}

/** The other ship at a relative bearing and range from an own ship at (0, 0). */
export function placeOther(own: ShipState, bearing: number, range: number, course: number, speed: number): ShipState {
  const b = rad(own.course + bearing)
  return { x: own.x + Math.sin(b) * range, y: own.y + Math.cos(b) * range, course: norm360(course), speed }
}

export type Side = 'port' | 'starboard'
export interface Order {
  at: number
  course: number
  side: Side
}

function step(ship: ShipState, order: Order | null): ShipState {
  let course = ship.course
  if (order) {
    const left = order.side === 'starboard' ? norm360(order.course - course) : norm360(course - order.course)
    const turn = Math.min(left > 359.9 ? 0 : left, TURN_RATE * STEP)
    course = norm360(course + (order.side === 'starboard' ? turn : -turn))
  }
  const v = velocity({ course, speed: ship.speed })
  return { x: ship.x + v.x * STEP, y: ship.y + v.y * STEP, course, speed: ship.speed }
}

/** The track of a ship that holds her course and speed. */
const straight = (ship: ShipState): ShipState[] => sail(ship, [], MAX_MINUTES)

const orderAt = (orders: readonly Order[], t: number): Order | null => orders.findLast((o) => o.at <= t + 1e-9) ?? null

/** The course line from `ship` under `orders`, one sample every `STEP` minutes. */
function sail(ship: ShipState, orders: readonly Order[], minutes: number): ShipState[] {
  const out = [ship]
  const n = Math.round(minutes / STEP)
  for (let i = 0; i < n; i++) out.push(step(out[i]!, orderAt(orders, i * STEP)))
  return out
}

function closest(a: readonly ShipState[], b: readonly ShipState[]): { range: number; at: number } {
  let best = { range: Infinity, at: 0 }
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) {
    const range = rangeTo(a[i]!, b[i]!)
    if (range < best.range) best = { range, at: i * STEP }
  }
  return best
}

export interface Manoeuvre {
  side: Side
  /** Degrees off the first course. */
  degrees: number
  /** Turn away, then back to the first course. */
  orders: Order[]
  range: number
}

interface Search {
  at: number
  sides: readonly Side[]
  from: number
  to: number
  safe: number
}

/** A turn at `at`, and the way back as soon as the first course is clear again. */
function tryTurn(me: ShipState, others: readonly ShipState[], at: number, side: Side, degrees: number, safe: number): Manoeuvre {
  const away: Order = { at, side, course: norm360(me.course + (side === 'starboard' ? degrees : -degrees)) }
  const out = sail(me, [away], MAX_MINUTES)
  const settled = Math.ceil((at + degrees / TURN_RATE + 1) / STEP)
  let back: Order | null = null
  for (let i = settled; i < out.length; i++) {
    const here = { ...out[i]!, course: me.course }
    const next = approach(here, others[i]!)
    if ((next.closing ? next.cpa : rangeTo(here, others[i]!)) >= safe) {
      back = { at: i * STEP, side: side === 'starboard' ? 'port' : 'starboard', course: me.course }
      break
    }
  }
  const orders = back ? [away, back] : [away]
  return { side, degrees, orders, range: closest(sail(me, orders, MAX_MINUTES), others).range }
}

/** The smallest turn that passes at a safe distance from a ship that sails `others`; else the best there is. */
function findTurn(me: ShipState, others: readonly ShipState[], { at, sides, from, to, safe }: Search): Manoeuvre {
  let best: Manoeuvre | null = null
  for (let degrees = from; degrees <= to; degrees += 5) {
    const tried = sides.map((side) => tryTurn(me, others, at, side, degrees, safe)).sort((a, b) => b.range - a.range)[0]!
    if (tried.range >= safe * 0.92) return tried
    if (!best || tried.range > best.range) best = tried
  }
  return best!
}

/** `rules`: each does her part. `oneFails`: the ship that has to act does nothing. `nobody`: neither acts. */
export const POLICIES = ['rules', 'oneFails', 'nobody'] as const
export type Policy = (typeof POLICIES)[number]

export type Who = 'own' | 'other'
export type RunEventKind = 'steady' | 'clear' | 'turn' | 'holdOn' | 'doubt' | 'late' | 'resume' | 'collision' | 'passed'

export interface RunEvent {
  at: number
  kind: RunEventKind
  who?: Who
  side?: Side
  degrees?: number
}

export interface Run {
  own: ShipState[]
  other: ShipState[]
  /** Minutes. */
  end: number
  /** The closest the two come. */
  closest: { range: number; at: number }
  collision: boolean
  events: RunEvent[]
}

/** Minutes after the start when a ship that acts in good time acts. */
const EARLY = 1

function finish(own: ShipState, ownOrders: Order[], other: ShipState, otherOrders: Order[], events: RunEvent[]): Run {
  const a = sail(own, ownOrders, MAX_MINUTES)
  const b = sail(other, otherOrders, MAX_MINUTES)
  const hit = a.findIndex((s, i) => rangeTo(s, b[i]!) <= COLLISION_MILES)
  const near = closest(a, b)
  const last = Math.max(near.at, ...ownOrders.map((o) => o.at), ...otherOrders.map((o) => o.at))
  const end = hit >= 0 ? hit * STEP : Math.min(MAX_MINUTES, Math.max(8, last + 4))
  const n = Math.round(end / STEP) + 1
  const all = [...events, { at: hit >= 0 ? end : near.at, kind: hit >= 0 ? ('collision' as const) : ('passed' as const) }]
  return { own: a.slice(0, n), other: b.slice(0, n), end, closest: hit >= 0 ? { range: 0, at: end } : near, collision: hit >= 0, events: all.filter((e) => e.at <= end + 1e-9).sort((x, y) => x.at - y.at) }
}

const turnEvents = (who: Who, m: Manoeuvre, kind: 'turn' | 'late'): RunEvent[] => [
  { at: m.orders[0]!.at, kind, who, side: m.side, degrees: m.degrees },
  ...(m.orders[1] ? [{ at: m.orders[1].at, kind: 'resume' as const, who }] : []),
]

/** Which way and how far a ship that has to keep clear may turn, by the kind of meeting as she sees it. */
const giveWaySearch = (kind: EncounterKind): Search =>
  kind === 'overtaking' ? { at: EARLY, sides: ['starboard', 'port'], from: 15, to: 60, safe: SAFE_MILES } : { at: EARLY, sides: ['starboard'], from: 30, to: 110, safe: SAFE_MILES }

/** Plays a meeting of two power-driven vessels in sight of one another. */
export function runEncounter(own: ShipState, other: ShipState, policy: Policy): Run {
  const now = situation(own, other)
  if (!now.risk) return finish(own, [], other, [], [{ at: 0, kind: 'clear' }])
  const steady: RunEvent = { at: 0, kind: 'steady' }
  if (policy === 'nobody') return finish(own, [], other, [], [steady])
  const seen = situation(other, own)
  if (now.role === 'both') {
    const mine = findTurn(own, straight(other), giveWaySearch('headOn'))
    const hers = findTurn(other, straight(own), giveWaySearch('headOn'))
    if (policy === 'oneFails') return finish(own, mine.orders, other, [], [steady, ...turnEvents('own', mine, 'turn')])
    return finish(own, mine.orders, other, hers.orders, [steady, ...turnEvents('own', mine, 'turn'), ...turnEvents('other', hers, 'turn')])
  }
  const ownActs = now.role === 'giveWay'
  if (policy === 'rules') {
    const who: Who = ownActs ? 'own' : 'other'
    const m = ownActs ? findTurn(own, straight(other), giveWaySearch(now.kind)) : findTurn(other, straight(own), giveWaySearch(seen.kind))
    const events: RunEvent[] = [steady, ...turnEvents(who, m, 'turn'), { at: EARLY, kind: 'holdOn', who: ownActs ? 'other' : 'own' }]
    return finish(own, ownActs ? m.orders : [], other, ownActs ? [] : m.orders, events)
  }
  // The give-way vessel does nothing: the stand-on vessel signals her doubt and then acts herself (Rule 17).
  const who: Who = ownActs ? 'other' : 'own'
  const at = now.tcpa * 0.5
  const crossing = now.kind === 'crossing'
  // Not to port for a ship on her own port side; an overtaken ship turns away from the one that comes up.
  const search: Search = { at, sides: crossing ? ['starboard'] : ['starboard', 'port'], from: crossing ? 60 : 30, to: 150, safe: SAFE_MILES * 0.5 }
  const m = ownActs ? findTurn(other, straight(own), search) : findTurn(own, straight(other), search)
  const events: RunEvent[] = [steady, { at: EARLY, kind: 'holdOn', who }, { at: now.tcpa * 0.3, kind: 'doubt', who }, ...turnEvents(who, m, 'late')]
  return finish(own, ownActs ? [] : m.orders, other, ownActs ? m.orders : [], events)
}

/* Restricted visibility: vessels not in sight of one another (Rule 19). */

/** Where a contact found by radar alone lies, as Rule 19(d) divides the horizon. */
export type FogSector = 'forward' | 'starboardAft' | 'portAft' | 'astern'
/** Within this many degrees of right astern, neither side is "towards" her. */
const RIGHT_ASTERN = 5

export function fogSector(bearing: number): FogSector {
  const b = norm180(bearing)
  if (Math.abs(b) < 90) return 'forward'
  if (Math.abs(b) >= 180 - RIGHT_ASTERN) return 'astern'
  return b > 0 ? 'starboardAft' : 'portAft'
}

/** The alteration to avoid, so far as possible. Null: right astern, where either side leads away from her. */
export function fogAvoid(bearing: number): Side | null {
  const sector = fogSector(bearing)
  return sector === 'forward' ? 'port' : sector === 'starboardAft' ? 'starboard' : sector === 'portAft' ? 'port' : null
}

/**
 * The turn a careful officer makes for a radar contact. Right astern the Rule leaves the side open: port, because the
 * ship astern has us ahead and will rather turn to starboard. A ship that is overtaking may pass on either side: she
 * leaves the contact on the side where it lies.
 */
export function fogSide(me: ShipState, contact: ShipState): Side {
  const { bearing, aspect } = situation(me, contact)
  if (Math.abs(aspect) > OVERTAKING_FROM && Math.abs(bearing) < 90) return bearing > 0 ? 'port' : 'starboard'
  return fogAvoid(bearing) === 'port' ? 'starboard' : 'port'
}

/** `track`: how the contact will move, as far as the radar plot has shown it. */
const fogTurn = (me: ShipState, contact: ShipState, track: readonly ShipState[]): Manoeuvre => findTurn(me, track, { at: EARLY, sides: [fogSide(me, contact)], from: 30, to: 120, safe: SAFE_MILES })

/** In fog both have to act; there is no stand-on vessel. `oneFails`: only the own ship acts. */
export function runFog(own: ShipState, contact: ShipState, policy: Policy): Run {
  if (!situation(own, contact).risk) return finish(own, [], contact, [], [{ at: 0, kind: 'clear' }])
  const steady: RunEvent = { at: 0, kind: 'steady' }
  if (policy === 'nobody') return finish(own, [], contact, [], [steady])
  const mine = fogTurn(own, contact, straight(contact))
  if (policy === 'oneFails') return finish(own, mine.orders, contact, [], [steady, ...turnEvents('own', mine, 'turn')])
  // She goes on plotting, so she sees our turn and makes hers large enough for it.
  const hers = fogTurn(contact, own, sail(own, mine.orders, MAX_MINUTES))
  // Neither goes back to her course before both are clear.
  const back = Math.max(mine.orders[1]?.at ?? 0, hers.orders[1]?.at ?? 0)
  if (hers.orders[1]) hers.orders[1].at = back
  return finish(own, mine.orders, contact, hers.orders, [steady, ...turnEvents('own', mine, 'turn'), ...turnEvents('other', hers, 'turn')])
}

/** The state at any moment, between two samples. */
export function sampleAt(track: readonly ShipState[], minutes: number): ShipState {
  const at = Math.max(0, Math.min(track.length - 1, minutes / STEP))
  const i = Math.floor(at)
  const a = track[i]!
  const b = track[i + 1]
  const part = at - i
  if (!b || part === 0) return a
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, course: norm360(a.course + norm180(b.course - a.course) * part), speed: a.speed }
}

/* Ready-made meetings. The range is set so that they would meet after about 12 minutes. */

export const PRESETS = ['headOn', 'crossingStarboard', 'crossingPort', 'overtaking', 'overtaken'] as const
export type PresetId = (typeof PRESETS)[number]

export interface Meeting {
  ownSpeed: number
  bearing: number
  range: number
  course: number
  speed: number
}

const MINUTES_TO_MEET = 12
export const RANGE_LIMITS = [1.5, 8] as const

function meeting(ownSpeed: number, bearing: number, speed: number, away = false): Meeting {
  const own = { course: 0, speed: ownSpeed }
  const course = collisionCourse(own, bearing, speed, away) ?? norm360(bearing + 180)
  const v = velocity({ course, speed })
  const closing = Math.hypot(v.x, v.y - ownSpeed / 60)
  return { ownSpeed, bearing, speed, course: Math.round(course) % 360, range: Math.round(Math.max(RANGE_LIMITS[0], Math.min(RANGE_LIMITS[1], closing * MINUTES_TO_MEET)) * 10) / 10 }
}

export const MEETINGS: Readonly<Record<PresetId, Meeting>> = {
  headOn: meeting(12, 0, 12),
  crossingStarboard: meeting(12, 45, 12),
  crossingPort: meeting(12, -50, 13),
  overtaking: meeting(16, 4, 7, true),
  overtaken: meeting(9, 160, 20),
}

export function shipsOf(m: Meeting): { own: ShipState; other: ShipState } {
  const own: ShipState = { x: 0, y: 0, course: 0, speed: m.ownSpeed }
  return { own, other: placeOther(own, m.bearing, m.range, m.course, m.speed) }
}

/** A radar contact on a steady bearing. A contact from abaft the beam has to be the faster ship. */
export function fogMeeting(bearing: number): Meeting {
  const aft = Math.abs(norm180(bearing)) >= 60
  return meeting(aft ? 10 : 12, bearing, aft ? 18 : 12)
}
