/**
 * The height of tide between a high and a low water, by the cosine curve and by the rule of twelfths. Times are minutes
 * on one clock; the second tide is the next one after the first.
 */
import { AstroInputError as InputError } from '@/lib/astro/angles'
import { step, type Step } from '@/lib/astro/steps'

export interface TidePoint {
  minutes: number
  height: number
}

const DAY = 1440
const TWELFTHS = [0, 1, 3, 6, 9, 11, 12]

/** The second tide on the first one's day count: earlier on the clock means the next day. */
export const nextTide = (first: TidePoint, second: TidePoint): TidePoint => ({ ...second, minutes: second.minutes + (second.minutes <= first.minutes ? DAY : 0) })

const part = (a: TidePoint, b: TidePoint, t: number): number => Math.max(0, Math.min(1, (t - a.minutes) / (b.minutes - a.minutes)))

export const cosineHeight = (a: TidePoint, b: TidePoint, t: number): number => a.height + ((b.height - a.height) * (1 - Math.cos(Math.PI * part(a, b, t)))) / 2

export function twelfthsHeight(a: TidePoint, b: TidePoint, t: number): number {
  const sixth = part(a, b, t) * 6
  const i = Math.min(5, Math.floor(sixth))
  const done = TWELFTHS[i]! + (TWELFTHS[i + 1]! - TWELFTHS[i]!) * (sixth - i)
  return a.height + ((b.height - a.height) * done) / 12
}

export interface TideResult {
  first: TidePoint
  second: TidePoint
  rising: boolean
  range: number
  duration: number
  /** At the wanted time, when one was given. */
  at: { minutes: number; cosine: number; twelfths: number } | null
  /** When the wanted height is reached; null when it lies outside the two tides. */
  reached: number | null
  steps: Step[]
  warnings: string[]
}

export const clock = (minutes: number): string => {
  const m = ((Math.round(minutes) % DAY) + DAY) % DAY
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function solveTide(input: { first: TidePoint; second: TidePoint; at?: number; height?: number }): TideResult {
  const first = input.first
  const second = nextTide(first, input.second)
  const duration = second.minutes - first.minutes
  const range = Math.abs(second.height - first.height)
  if (range === 0) throw new InputError('the two heights are the same: enter one high water and one low water')
  const warnings: string[] = []
  if (duration < 180 || duration > 600) warnings.push('High and low water are usually 5 to 7 hours apart. Check the two times.')
  const m = (v: number): string => `${v.toFixed(2)} m`
  const steps = [step('range', 'Range = high − low', m(range), range), step('duration', 'Time between the tides', `${Math.floor(duration / 60)}h ${String(Math.round(duration % 60)).padStart(2, '0')}m`, duration, 'minutes')]
  let at: TideResult['at'] = null
  if (input.at !== undefined) {
    const t = input.at < first.minutes ? input.at + DAY : input.at
    if (t > second.minutes) throw new InputError(`the time must lie between the two tides, ${clock(first.minutes)} and ${clock(second.minutes)}`)
    at = { minutes: t, cosine: cosineHeight(first, second, t), twelfths: twelfthsHeight(first, second, t) }
    const angle = part(first, second, t) * 180
    steps.push(
      step('angle', 'Angle = 180° × time since the first tide ÷ duration', `${angle.toFixed(1)}°`, angle, 'deg'),
      step('cosine', 'Height = h1 + (h2 − h1) × (1 − cos angle) ÷ 2', m(at.cosine), at.cosine),
      step('twelfths', 'Rule of twelfths (1, 2, 3, 3, 2, 1)', m(at.twelfths), at.twelfths),
    )
  }
  let reached: number | null = null
  if (input.height !== undefined) {
    const f = (input.height - first.height) / (second.height - first.height)
    if (f >= 0 && f <= 1) {
      reached = first.minutes + (duration * Math.acos(1 - 2 * f)) / Math.PI
      steps.push(step('reached', `Height ${input.height.toFixed(2)} m is reached at`, clock(reached), reached))
    }
  }
  return { first, second, rising: second.height > first.height, range, duration, at, reached, steps, warnings }
}
