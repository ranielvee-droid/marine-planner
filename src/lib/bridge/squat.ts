/**
 * Squat and under-keel clearance. Barrass's simple formulas, V in knots through the water, squat in metres:
 * open water Cb·V² ÷ 100, confined channel 2·Cb·V² ÷ 100. They give the greatest squat, by the bow for a full ship
 * (Cb over 0.7) and by the stern for a fine one (Cb under 0.7), on an even keel when stopped.
 */
import { AstroInputError as InputError } from '@/lib/astro/angles'
import { step, type Step } from '@/lib/astro/steps'

export type Water = 'open' | 'confined'

export const squatM = (cb: number, speed: number, water: Water): number => ((water === 'confined' ? 2 : 1) * cb * speed ** 2) / 100

export interface UkcInput {
  /** Charted depth and height of tide, metres. */
  depth: number
  tide: number
  /** Deepest draught, metres, stopped. */
  draught: number
  cb: number
  speed: number
  water: Water
  /** Taken off for heel, swell and anything else, metres. */
  allowance?: number
  /** The company's or the port's least clearance, metres. */
  minimum?: number
}

export interface UkcResult {
  waterDepth: number
  staticUkc: number
  squat: number
  ukc: number
  /** Which end sinks more. */
  end: 'bow' | 'stern' | 'even'
  /** Fastest speed that keeps the minimum; null without a minimum, 0 when even stopped it is not there. */
  maxSpeed: number | null
  verdict: 'aground' | 'below' | 'ok' | 'none'
  steps: Step[]
  warnings: string[]
}

export function underKeel(input: UkcInput): UkcResult {
  const { depth, tide, draught, cb, speed, water } = input
  const allowance = input.allowance ?? 0
  if (cb < 0.3 || cb > 1) throw new InputError('the block coefficient must be between 0.30 and 1.00')
  if (draught <= 0) throw new InputError('the draught must be more than 0')
  if (speed < 0) throw new InputError('the speed must not be negative')
  const m = (v: number): string => `${v.toFixed(2)} m`
  const waterDepth = depth + tide
  const staticUkc = waterDepth - draught
  const squat = squatM(cb, speed, water)
  const ukc = staticUkc - squat - allowance
  const min = input.minimum
  const factor = (water === 'confined' ? 2 : 1) * cb
  const room = min === undefined ? 0 : staticUkc - allowance - min
  const maxSpeed = min === undefined ? null : room <= 0 ? 0 : Math.sqrt((room * 100) / factor)
  const warnings: string[] = []
  const ratio = waterDepth / draught
  if (staticUkc > 0 && ratio < 1.1) warnings.push('The water is less than 1.1 times the draught: squat can be greater than the formula gives.')
  return {
    waterDepth,
    staticUkc,
    squat,
    ukc,
    end: Math.abs(cb - 0.7) < 0.005 ? 'even' : cb > 0.7 ? 'bow' : 'stern',
    maxSpeed,
    verdict: ukc <= 0 ? 'aground' : min === undefined ? 'none' : ukc < min ? 'below' : 'ok',
    steps: [
      step('waterDepth', 'Depth of water = charted depth + tide', m(waterDepth), waterDepth),
      step('staticUkc', 'Clearance stopped = depth − draught', m(staticUkc), staticUkc),
      step('squat', water === 'confined' ? 'Squat = 2 × Cb × V² ÷ 100' : 'Squat = Cb × V² ÷ 100', m(squat), squat),
      ...(allowance ? [step('allowance', 'Allowance for heel and swell', m(allowance), allowance)] : []),
      step('ukc', 'Clearance under way', m(ukc), ukc),
      ...(maxSpeed === null ? [] : [step('maxSpeed', 'Fastest speed that keeps the minimum', `${maxSpeed.toFixed(1)} kn`, maxSpeed)]),
    ],
    warnings,
  }
}
