/**
 * The planning tools' path from typed inputs to the core (sun and moon, noon, Polaris, stars, CPA, squat, tide,
 * passage). Pure, like calc.ts, so tests drive exactly what the screens use.
 */
import type { GyroErrorResult, LatitudeResult, NoonResult, SkyBody, SunMoonDay } from '@/lib/astro'
import { solveCpa, type CpaResult, type Motion } from '@/lib/bridge/cpa'
import { solvePassage, type PassageResult } from '@/lib/bridge/passage'
import { squatM, underKeel, type UkcResult, type Water } from '@/lib/bridge/squat'
import { solveTide, type TideResult } from '@/lib/bridge/tide'

import type { Astro } from './astro'
import { attempt, incomplete, type CalcResult } from './calc'
import { combine, resolveObservation, resolvePosition, resolveTime, type InputKey, type LatLonValue, type ObservationState, type ObservationValue, type PositionState, type Resolved, type ResolvedTime, type TimeMode, type TimeState } from './inputs'
import { parseAngle, parseBearing, parseClock, parseNumber, parseZoneDescription, type Parsed } from './parse'
import { tagSteps, type WorkingStep } from './working'

export interface Limits {
  min: number
  max: number
  unit?: RegExp
}

/** What each figure field takes. One place for the field's message and the calculation. */
export const LIMITS = {
  range: { min: 0.05, max: 100, unit: /\s*(nm|m)$/i },
  interval: { min: 0.5, max: 120, unit: /\s*min$/i },
  after: { min: 0, max: 120, unit: /\s*min$/i },
  minCpa: { min: 0, max: 20, unit: /\s*nm$/i },
  speed: { min: 0, max: 60, unit: /\s*(kn|kt|kts)$/i },
  depth: { min: 0, max: 500, unit: /\s*m$/i },
  tide: { min: -5, max: 20, unit: /\s*m$/i },
  draught: { min: 0.5, max: 40, unit: /\s*m$/i },
  cb: { min: 0.3, max: 1 },
  allowance: { min: 0, max: 20, unit: /\s*m$/i },
  minUkc: { min: 0, max: 30, unit: /\s*m$/i },
  leg: { min: 50, max: 3000, unit: /\s*nm$/i },
} as const satisfies Record<string, Limits>

const from = <T>(p: Parsed<T>, key: InputKey): Resolved<T> => (p.ok ? { ok: true, value: p.value } : { ok: false, missing: [key] })
const number = (text: string, limits: Limits, key: InputKey): Resolved<number> => from(parseNumber(text, limits), key)
/** An empty box is "not given"; one that does not read is still named as missing. */
const optional = <T>(text: string, r: Resolved<T>): Resolved<T | undefined> => (text.trim() === '' ? { ok: true, value: undefined } : r)
const dut = (dut1Seconds: number) => (dut1Seconds === 0 ? {} : { dut1Seconds })

// ---------------------------------------------------------------------------------------------
// Sun and Moon

export interface SunMoonForm {
  mode: TimeMode
  date: string | null
  zd: string
  pos: PositionState
  /** Height of eye to allow for, or null for sea level as the almanac prints. */
  heightOfEyeM: number | null
}

export interface SunMoonOutput {
  day: SunMoonDay
  position: LatLonValue
  start: Date
  /** Minutes to add to UTC for the clock shown. */
  offset: number
  working: WorkingStep[]
}

export function computeSunMoon(astro: Astro, form: SunMoonForm, dut1Seconds: number): CalcResult<SunMoonOutput> {
  const zone = form.mode === 'zone' ? from(parseZoneDescription(form.zd), 'zd') : ({ ok: true, value: 0 } as const)
  const inputs = combine<{ date: string; zd: number; pos: LatLonValue }>({ date: form.date ? { ok: true, value: form.date } : { ok: false, missing: ['date'] }, zd: zone, pos: resolvePosition(form.pos) })
  if (!inputs.ok) return incomplete(inputs)
  return attempt(() => {
    const { date, zd, pos } = inputs.value
    const offset = form.mode === 'zone' ? -zd * 60 : form.mode === 'lmt' ? pos.lon * 4 : 0
    const start = new Date(Date.parse(`${date}T00:00:00Z`) - Math.round(offset * 60_000))
    const options = { ...dut(dut1Seconds), ...(form.heightOfEyeM === null ? {} : { heightOfEyeM: form.heightOfEyeM }) }
    const day = astro.sunMoonDay(start, pos, options)
    const working: WorkingStep[] = []
    for (const id of ['sunrise', 'sunset'] as const) {
      const event = day.sun.find((e) => e.id === id)
      if (!event) continue
      const sun = astro.bodyPosition('sun', event.utc, dut(dut1Seconds))
      const zenith = 90 + (50 + day.dipMin) / 60
      const cosH = (astro.cosd(zenith) - astro.sind(pos.lat) * astro.sind(sun.dec)) / (astro.cosd(pos.lat) * astro.cosd(sun.dec))
      const hour = astro.acosd(Math.max(-1, Math.min(1, cosH)))
      const lha = id === 'sunrise' ? 360 - hour : hour
      const { step, formatDM, formatDec, formatHourAngle, norm360 } = astro
      working.push(
        ...tagSteps(
          [
            step('zenith', day.dipMin ? 'Zenith distance = 90° 50′ + dip' : 'Zenith distance (refraction 34′ + semi-diameter 16′)', formatDM(zenith), zenith, 'deg'),
            step('dec', 'Declination of the Sun', formatDec(sun.dec), sun.dec, 'deg'),
            step('hour', 'cos H = (cos z − sin L·sin d) ÷ (cos L·cos d)', formatDM(hour), hour, 'deg'),
            step('lha', id === 'sunrise' ? 'LHA = 360° − H' : 'LHA = H', formatHourAngle(lha), lha, 'deg'),
            step('gha', 'GHA = LHA − longitude (E +)', formatHourAngle(norm360(lha - pos.lon)), norm360(lha - pos.lon), 'deg'),
            step('utc', 'The Sun has this GHA at', astro.formatUtc(event.utc)),
          ],
          id,
        ),
      )
    }
    return { day, position: pos, start, offset, working }
  })
}

/** "05:42", rounded to the minute, on the clock `offset` minutes ahead of UTC. */
export function hhmm(utc: Date, offset = 0): string {
  return new Date(Math.round(utc.getTime() / 60_000 + offset) * 60_000).toISOString().slice(11, 16)
}

// ---------------------------------------------------------------------------------------------
// Noon

export interface NoonForm {
  time: TimeState
  pos: PositionState
  course: string
  speed: string
  limb: 'lower' | 'upper'
  bearing: 'auto' | 'N' | 'S'
  obs: ObservationState
  hs: string
}

export interface NoonOutput {
  noon: NoonResult
  time: ResolvedTime
  position: LatLonValue
  course: number
  speed: number
  obs: ObservationValue
  hs: number | null
  working: WorkingStep[]
}

const angle = (text: string): Resolved<number> => {
  const p = parseAngle(text, 'alt')
  return p.ok ? { ok: true, value: p.value.deg } : { ok: false, missing: ['hs'] }
}

export function computeNoon(astro: Astro, form: NoonForm, dut1Seconds: number): CalcResult<NoonOutput> {
  const pos = resolvePosition(form.pos)
  const moving = form.speed.trim() !== '' && Number(form.speed) !== 0
  const inputs = combine<{ time: ResolvedTime; position: LatLonValue; course: number | undefined; speed: number | undefined; obs: ObservationValue; hs: number | undefined }>({
    time: resolveTime(form.time, astro, pos.ok ? pos.value.lon : null),
    position: pos,
    course: moving ? from(parseBearing(form.course), 'course') : optional(form.course, from(parseBearing(form.course), 'course')),
    speed: optional(form.speed, number(form.speed, LIMITS.speed, 'speed')),
    obs: resolveObservation(form.obs),
    hs: optional(form.hs, angle(form.hs)),
  })
  if (!inputs.ok) return incomplete(inputs)
  return attempt(() => {
    const { time, position, course = 0, speed = 0, obs, hs } = inputs.value
    const noon = astro.noonSight({ utc: time.utc, dr: position, course, speed, limb: form.limb, ...obs, ...dut(dut1Seconds), ...(hs === undefined ? {} : { hs }), ...(form.bearing === 'auto' ? {} : { bearing: form.bearing }) })
    const corrections = new Set((noon.correction?.steps ?? []).map((s) => s.key))
    const latitude = new Set(['zenithDistance', 'lat'])
    return { noon, time, position, course, speed, obs, hs: hs ?? null, working: [...tagSteps(time.steps, 'time'), ...tagSteps(noon.steps, (s) => (corrections.has(s.key) ? 'corrections' : latitude.has(s.key) ? 'latitude' : 'noon'))] }
  })
}

// ---------------------------------------------------------------------------------------------
// Polaris

export interface PolarisForm {
  time: TimeState
  pos: PositionState
  obs: ObservationState
  hs: string
  gyro: string
}

export interface PolarisOutput {
  result: LatitudeResult & { lha: number; position: { dec: number; ghaAries: number } }
  ho: number
  hs: number
  time: ResolvedTime
  position: LatLonValue
  obs: ObservationValue
  /** True bearing of Polaris at the latitude found. */
  bearing: number
  gyroBearing: number | null
  gyro: GyroErrorResult | null
  latDifferenceMin: number
  warnings: string[]
  working: WorkingStep[]
}

export function computePolaris(astro: Astro, form: PolarisForm, dut1Seconds: number): CalcResult<PolarisOutput> {
  const pos = resolvePosition(form.pos)
  const inputs = combine<{ time: ResolvedTime; position: LatLonValue; obs: ObservationValue; hs: number; gyro: number | undefined }>({
    time: resolveTime(form.time, astro, pos.ok ? pos.value.lon : null),
    position: pos,
    obs: resolveObservation(form.obs),
    hs: angle(form.hs),
    gyro: optional(form.gyro, from(parseBearing(form.gyro), 'gyro')),
  })
  if (!inputs.ok) return incomplete(inputs)
  return attempt(() => {
    const { time, position, obs, hs, gyro } = inputs.value
    if (position.lat < 0) throw new astro.AstroInputError('Polaris is seen from the northern hemisphere only: check the latitude')
    const corrected = astro.correctAltitude({ hs, body: 'star', ...obs })
    const result = astro.latitudeByPolaris({ ho: corrected.ho, utc: time.utc, lon: position.lon, ...dut(dut1Seconds) })
    const sky = astro.computeHcZn(result.lat, result.position.dec, result.lha)
    const check = gyro === undefined ? null : astro.gyroError({ trueBearing: sky.zn, gyroBearing: gyro })
    const latDifferenceMin = (result.lat - position.lat) * 60
    const warnings = [...corrected.warnings, ...result.warnings]
    if (Math.abs(latDifferenceMin) > 30) warnings.push('The latitude is more than 30′ from the DR. Check the altitude, the time and that the star was Polaris.')
    return {
      result,
      ho: corrected.ho,
      hs,
      time,
      position,
      obs,
      bearing: sky.zn,
      gyroBearing: gyro ?? null,
      gyro: check,
      latDifferenceMin,
      warnings,
      working: [
        ...tagSteps(time.steps, 'time'),
        ...tagSteps(corrected.steps, 'corrections'),
        ...tagSteps(result.steps, (s) => (s.key === 'ho' || s.key === 'correction' || s.key === 'lat' ? 'latitude' : 'almanac')),
        ...tagSteps([astro.step('zn', 'True bearing of Polaris', astro.formatBearing(sky.zn), sky.zn, 'deg')], 'azimuth'),
        ...(check ? tagSteps(check.steps, 'gyro') : []),
      ],
    }
  })
}

// ---------------------------------------------------------------------------------------------
// Stars

export interface StarsForm {
  time: TimeState
  pos: PositionState
}

export interface StarsOutput {
  sky: SkyBody[]
  best: SkyBody[]
  time: ResolvedTime
  /** The time of the sky shown: the time entered plus the slider. */
  utc: Date
  position: LatLonValue
  sunAltitude: number
  working: WorkingStep[]
}

export function computeStars(astro: Astro, form: StarsForm, shiftMinutes: number, dut1Seconds: number): CalcResult<StarsOutput> {
  const pos = resolvePosition(form.pos)
  const inputs = combine<{ time: ResolvedTime; position: LatLonValue }>({ time: resolveTime(form.time, astro, pos.ok ? pos.value.lon : null), position: pos })
  if (!inputs.ok) return incomplete(inputs)
  return attempt(() => {
    const { time, position } = inputs.value
    const utc = new Date(time.utc.getTime() + shiftMinutes * 60_000)
    const options = dut(dut1Seconds)
    const sky = astro.skyAt(utc, position, options)
    const aries = astro.ghaAries(utc, options)
    const { step, formatHourAngle, norm360 } = astro
    return {
      sky,
      best: astro.bestThree(sky),
      time,
      utc,
      position,
      sunAltitude: astro.altitudeOf('sun', utc, position, options),
      working: [
        ...tagSteps(time.steps, 'time'),
        ...tagSteps(
          [
            step('utc', 'Time of the sky', astro.formatUtc(utc)),
            step('ghaAries', 'GHA Aries', formatHourAngle(aries), aries, 'deg'),
            step('lhaAries', 'LHA Aries = GHA + longitude (E +)', formatHourAngle(norm360(aries + position.lon)), norm360(aries + position.lon), 'deg'),
          ],
          'almanac',
        ),
      ],
    }
  })
}

/** The middle of the time when both the horizon and the stars show: between civil and nautical twilight. */
export function starTime(astro: Astro, when: 'dawn' | 'dusk', date: string, at: LatLonValue): Date | null {
  const start = new Date(Date.parse(`${date}T00:00:00Z`) - at.lon * 240_000)
  const { sun } = astro.sunMoonDay(start, at)
  const find = (id: string) => sun.find((e) => e.id === id)?.utc.getTime()
  const [civil, nautical] = when === 'dawn' ? [find('civilDawn'), find('nauticalDawn')] : [find('civilDusk'), find('nauticalDusk')]
  if (civil === undefined || nautical === undefined) return null
  return new Date(Math.round((civil + nautical) / 2 / 60_000) * 60_000)
}

// ---------------------------------------------------------------------------------------------
// CPA

export interface CpaForm {
  course: string
  speed: string
  range1: string
  bearing1: string
  range2: string
  bearing2: string
  interval: string
  limit: string
  trial: (Motion & { after: string }) | null
}

export interface CpaOutput {
  result: CpaResult
  own: Motion
  trial: (Motion & { after: number }) | null
  interval: number
  limit: number | null
  working: WorkingStep[]
}

export function computeCpa(form: CpaForm): CalcResult<CpaOutput> {
  const inputs = combine<{ course: number; speed: number; range1: number; bearing1: number; range2: number; bearing2: number; interval: number; after: number; limit: number | undefined }>({
    course: from(parseBearing(form.course), 'course'),
    speed: number(form.speed, LIMITS.speed, 'speed'),
    range1: number(form.range1, LIMITS.range, 'range1'),
    bearing1: from(parseBearing(form.bearing1), 'bearing1'),
    range2: number(form.range2, LIMITS.range, 'range2'),
    bearing2: from(parseBearing(form.bearing2), 'bearing2'),
    interval: number(form.interval, LIMITS.interval, 'interval'),
    after: form.trial ? number(form.trial.after, LIMITS.after, 'trialAfter') : { ok: true, value: 0 },
    limit: optional(form.limit, number(form.limit, LIMITS.minCpa, 'minCpa')),
  })
  if (!inputs.ok) return incomplete(inputs)
  return attempt(() => {
    const v = inputs.value
    const own = { course: v.course, speed: v.speed }
    const trial = form.trial ? { course: form.trial.course, speed: form.trial.speed, after: v.after } : null
    const result = solveCpa({ own, first: { range: v.range1, bearing: v.bearing1 }, second: { range: v.range2, bearing: v.bearing2 }, interval: v.interval, ...(trial ? { trial } : {}) })
    return { result, own, trial, interval: v.interval, limit: v.limit ?? null, working: tagSteps(result.steps, (s) => (s.key.startsWith('trial') ? 'trial' : 'plots')) }
  })
}

// ---------------------------------------------------------------------------------------------
// Squat

export interface SquatForm {
  depth: string
  tide: string
  draught: string
  cb: string
  speed: string
  allowance: string
  minimum: string
  water: Water
}

export interface SquatOutput {
  result: UkcResult
  draught: number
  speed: number
  cb: number
  minimum: number | null
  /** Squat and clearance at other speeds. */
  table: { speed: number; squat: number; ukc: number }[]
  working: WorkingStep[]
}

export function computeSquat(form: SquatForm): CalcResult<SquatOutput> {
  const inputs = combine<{ depth: number; tide: number | undefined; draught: number; cb: number; speed: number; allowance: number | undefined; minimum: number | undefined }>({
    depth: number(form.depth, LIMITS.depth, 'depth'),
    tide: optional(form.tide, number(form.tide, LIMITS.tide, 'tide')),
    draught: number(form.draught, LIMITS.draught, 'draught'),
    cb: number(form.cb, LIMITS.cb, 'cb'),
    speed: number(form.speed, LIMITS.speed, 'speed'),
    allowance: optional(form.allowance, number(form.allowance, LIMITS.allowance, 'allowance')),
    minimum: optional(form.minimum, number(form.minimum, LIMITS.minUkc, 'minUkc')),
  })
  if (!inputs.ok) return incomplete(inputs)
  return attempt(() => {
    const { depth, tide = 0, draught, cb, speed, allowance = 0, minimum } = inputs.value
    const result = underKeel({ depth, tide, draught, cb, speed, water: form.water, allowance, ...(minimum === undefined ? {} : { minimum }) })
    const table = [4, 6, 8, 10, 12, 14, 16].map((v) => {
      const squat = squatM(cb, v, form.water)
      return { speed: v, squat, ukc: result.staticUkc - allowance - squat }
    })
    return { result, draught, speed, cb, minimum: minimum ?? null, table, working: tagSteps(result.steps, 'clearance') }
  })
}

// ---------------------------------------------------------------------------------------------
// Tide

export interface TideForm {
  firstTime: string
  firstHeight: string
  secondTime: string
  secondHeight: string
  at: string
  height: string
}

export interface TideOutput {
  result: TideResult
  wantedHeight: number | null
  working: WorkingStep[]
}

export function computeTide(form: TideForm): CalcResult<TideOutput> {
  const minutes = (text: string, key: InputKey): Resolved<number> => {
    const p = parseClock(text)
    return p.ok ? { ok: true, value: p.value / 60 } : { ok: false, missing: [key] }
  }
  const nothing = form.at.trim() === '' && form.height.trim() === ''
  const inputs = combine<{ t1: number; h1: number; t2: number; h2: number; at: number | undefined; height: number | undefined }>({
    t1: minutes(form.firstTime, 'firstTime'),
    h1: number(form.firstHeight, LIMITS.tide, 'firstHeight'),
    t2: minutes(form.secondTime, 'secondTime'),
    h2: number(form.secondHeight, LIMITS.tide, 'secondHeight'),
    at: nothing ? { ok: false, missing: ['wanted'] } : optional(form.at, minutes(form.at, 'wantedTime')),
    height: optional(form.height, number(form.height, LIMITS.tide, 'wantedHeight')),
  })
  if (!inputs.ok) return incomplete(inputs)
  return attempt(() => {
    const { t1, h1, t2, h2, at, height } = inputs.value
    const result = solveTide({ first: { minutes: t1, height: h1 }, second: { minutes: t2, height: h2 }, ...(at === undefined ? {} : { at }), ...(height === undefined ? {} : { height }) })
    return { result, wantedHeight: height ?? null, working: tagSteps(result.steps, 'tide') }
  })
}

// ---------------------------------------------------------------------------------------------
// Passage

export interface PassageForm {
  from: PositionState
  to: PositionState
  leg: string
  speed: string
}

export interface PassageOutput {
  result: PassageResult
  from: LatLonValue
  to: LatLonValue
  speed: number | null
  working: WorkingStep[]
}

export function computePassage(form: PassageForm): CalcResult<PassageOutput> {
  const renamed = (r: Resolved<LatLonValue>, lat: InputKey, lon: InputKey): Resolved<LatLonValue> => (r.ok ? r : { ok: false, missing: r.missing.map((k) => (k === 'lat' ? lat : lon)) })
  const inputs = combine<{ a: LatLonValue; b: LatLonValue; leg: number; speed: number | undefined }>({
    a: renamed(resolvePosition(form.from), 'fromLat', 'fromLon'),
    b: renamed(resolvePosition(form.to), 'toLat', 'toLon'),
    leg: number(form.leg, LIMITS.leg, 'leg'),
    speed: optional(form.speed, number(form.speed, LIMITS.speed, 'speed')),
  })
  if (!inputs.ok) return incomplete(inputs)
  return attempt(() => {
    const { a, b, leg, speed } = inputs.value
    const result = solvePassage({ from: a, to: b, legMiles: leg })
    return { result, from: a, to: b, speed: speed ? speed : null, working: tagSteps(result.steps, 'track') }
  })
}
