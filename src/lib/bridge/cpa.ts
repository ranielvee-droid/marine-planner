/**
 * Closest point of approach from two radar plots of one contact, on a flat sea (fine for radar ranges). Positions are
 * relative to the own ship in nautical miles (x east, y north), bearings true, speeds in knots, times in minutes from
 * the second plot. A trial manoeuvre is taken as instant: a real ship needs time to turn or slow down.
 */
import { AstroInputError as InputError, formatBearing, norm180, norm360 } from '../astro/angles'
import { step, type Step } from '../astro/steps'

export interface Plot {
  range: number
  bearing: number
}
export interface Motion {
  course: number
  speed: number
}
export interface Vec {
  x: number
  y: number
}
export interface Cpa {
  /** Miles. */
  range: number
  /** Minutes after the second plot; negative when it has passed; null when the range stays the same. */
  minutes: number | null
  bearing: number
}

const RAD = Math.PI / 180
export const vec = (bearing: number, length: number): Vec => ({ x: Math.sin(bearing * RAD) * length, y: Math.cos(bearing * RAD) * length })
export const bearingOf = (v: Vec): number => norm360(Math.atan2(v.x, v.y) / RAD)
/** Miles a minute. */
const velocity = (m: Motion): Vec => vec(m.course, m.speed / 60)

function closest(at: Vec, rel: Vec): Cpa {
  const speed2 = rel.x ** 2 + rel.y ** 2
  if (Math.sqrt(speed2) * 60 < 0.05) return { range: Math.hypot(at.x, at.y), minutes: null, bearing: bearingOf(at) }
  const minutes = -(at.x * rel.x + at.y * rel.y) / speed2
  const p = { x: at.x + rel.x * minutes, y: at.y + rel.y * minutes }
  const range = Math.hypot(p.x, p.y)
  // On a collision course the bearing at the closest point is the bearing she comes down.
  return { range, minutes, bearing: range < 0.005 ? bearingOf(at) : bearingOf(p) }
}

export interface CpaInput {
  own: Motion
  first: Plot
  second: Plot
  /** Minutes between the plots. */
  interval: number
  trial?: Motion & { /** Minutes after the second plot. */ after: number }
}

export interface CpaResult {
  /** Where the contact is at the second plot. */
  at: Vec
  target: Motion
  relative: Motion
  now: Cpa
  /** Relative bearing the target sees the own ship on: green (+) starboard, red (−) port. */
  aspect: number
  trial: (Cpa & { relative: Motion; /** Where the contact is when the trial starts. */ from: Vec }) | null
  steps: Step[]
  warnings: string[]
}

export function solveCpa({ own, first, second, interval, trial }: CpaInput): CpaResult {
  if (!(interval > 0)) throw new InputError('the second plot must be later than the first')
  if (!(first.range > 0) || !(second.range > 0)) throw new InputError('the ranges must be more than 0')
  const [p1, p2] = [vec(first.bearing, first.range), vec(second.bearing, second.range)]
  const rel = { x: (p2.x - p1.x) / interval, y: (p2.y - p1.y) / interval }
  const ownV = velocity(own)
  const targetV = { x: rel.x + ownV.x, y: rel.y + ownV.y }
  const motion = (v: Vec): Motion => {
    const speed = Math.hypot(v.x, v.y) * 60
    return { course: speed < 0.05 ? 0 : bearingOf(v), speed }
  }
  const target = motion(targetV)
  const relative = motion(rel)
  const now = closest(p2, rel)
  const aspect = norm180(second.bearing + 180 - target.course)
  const warnings: string[] = []
  if (interval < 3) warnings.push('The plots are less than 3 minutes apart: small errors in range or bearing change the answer a lot.')
  if (target.speed > 45) warnings.push('The contact works out faster than 45 kn. Check the ranges, the bearings and the interval.')
  let trialResult: CpaResult['trial'] = null
  if (trial) {
    const from = { x: p2.x + rel.x * trial.after, y: p2.y + rel.y * trial.after }
    const v = velocity(trial)
    const newRel = { x: targetV.x - v.x, y: targetV.y - v.y }
    const c = closest(from, newRel)
    trialResult = { ...c, minutes: c.minutes === null ? null : c.minutes + trial.after, relative: motion(newRel), from }
    if (now.minutes !== null && now.minutes > 0 && trial.after >= now.minutes) warnings.push('The manoeuvre starts after the closest point of approach.')
  }
  const run = Math.hypot(p2.x - p1.x, p2.y - p1.y)
  const steps = [
    step('relRun', 'Relative run between the plots', `${run.toFixed(2)} nm in ${interval} min`, run, 'nm'),
    step('relCourse', 'Relative course', relative.speed < 0.05 ? '—' : formatBearing(relative.course), relative.course, 'deg'),
    step('relSpeed', 'Relative speed = run × 60 ÷ interval', `${relative.speed.toFixed(1)} kn`, relative.speed),
    step('target', 'Contact = relative + own motion', target.speed < 0.05 ? 'stopped' : `${formatBearing(target.course)}, ${target.speed.toFixed(1)} kn`),
    step('cpa', 'CPA: from the ship at right angles to the relative line', `${now.range.toFixed(2)} nm`, now.range, 'nm'),
    ...(now.minutes === null ? [] : [step('tcpa', 'TCPA = distance along the line ÷ relative speed', `${now.minutes.toFixed(1)} min`, now.minutes, 'minutes')]),
  ]
  if (trialResult) {
    steps.push(step('trialRel', 'After the manoeuvre: relative course and speed', `${formatBearing(trialResult.relative.course)}, ${trialResult.relative.speed.toFixed(1)} kn`))
    steps.push(step('trialCpa', 'After the manoeuvre: CPA', `${trialResult.range.toFixed(2)} nm`, trialResult.range, 'nm'))
  }
  return { at: p2, target, relative, now, aspect, trial: trialResult, steps, warnings }
}

/** How long to play it: past the last closest point by a third, between 12 minutes and 3 hours. */
export function playEnd(r: CpaResult): number {
  const last = Math.max(r.now.minutes ?? 0, r.trial?.minutes ?? 0)
  return Math.round(Math.min(180, Math.max(12, last * 1.33)))
}
