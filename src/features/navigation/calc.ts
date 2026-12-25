/**
 * The tools' calculation paths: typed inputs → the navigation core → what the screen shows and what the
 * log keeps. Pure functions of the inputs and the (lazily loaded) core, so the accuracy guard can drive
 * exactly the path the screens use (__tests__/accuracy.test.tsx).
 */
import type { AmplitudeConvention, BodyId, FixFromSightsResult, GyroCheckResult, Limb, SightInput, SightReduction, Step } from '@/lib/astro'
import type { NavLogValue } from '@/domain/types'

import type { Astro } from './astro'
import type { WorkingStep } from './working'
import {
  combine,
  resolveLat,
  resolveLon,
  resolveObservation,
  resolvePosition,
  resolveTime,
  resolveHoe,
  type InputKey,
  type LatLonValue,
  type ObservationState,
  type PositionState,
  type Resolved,
  type ResolvedTime,
  type TimeState,
} from './inputs'
import { parseAngle, parseBearing, parseNumber, parseVariation } from './parse'

export type CalcResult<T> = { status: 'incomplete'; missing: InputKey[] } | { status: 'error'; message: string } | ({ status: 'ready' } & T)

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/** Runs a core call; the core's refusal (AstroInputError) becomes the panel's reason. */
export function attempt<T>(fn: () => T): CalcResult<T> {
  try {
    return { status: 'ready', ...fn() }
  } catch (err) {
    return { status: 'error', message: errorMessage(err) }
  }
}

export function incomplete<T>(r: Resolved<unknown>): CalcResult<T> {
  return { status: 'incomplete', missing: r.ok ? [] : r.missing }
}

const CORRECTION_KEYS = new Set(['hs', 'indexCorrection', 'dip', 'ha', 'refraction', 'sdAugmented', 'semiDiameter', 'parallax', 'totalCorrection', 'ho'])
const ALMANAC_KEYS = new Set(['utc', 'dr', 'ghaAries', 'sha', 'gha', 'dec', 'lha', 'lat'])
const TRIANGLE_KEYS = new Set(['formulaHc', 'hc', 'formulaZn', 'z', 'zn'])
const INTERCEPT_KEYS = new Set(['intercept', 'interceptPoint', 'lopDirection'])

const tag = (steps: readonly Step[], group: string): WorkingStep[] => steps.map((s) => ({ ...s, group }))

/**
 * A sight's working in the owner's order: the corrections table (IE, dip, refraction, SD, parallax), then
 * the time conversion and GHA, Dec, LHA, then Hc and Zn, then the intercept and the position line.
 */
export function sightWorking(reduction: SightReduction, timeSteps: readonly Step[]): WorkingStep[] {
  const pick = (keys: Set<string>) => reduction.steps.filter((s) => keys.has(s.key))
  const known = new Set([...CORRECTION_KEYS, ...ALMANAC_KEYS, ...TRIANGLE_KEYS, ...INTERCEPT_KEYS])
  return [
    ...tag(pick(CORRECTION_KEYS), 'corrections'),
    ...tag(timeSteps, 'time'),
    ...tag(pick(ALMANAC_KEYS), 'almanac'),
    ...tag(pick(TRIANGLE_KEYS), 'triangle'),
    ...tag(pick(INTERCEPT_KEYS), 'intercept'),
    ...tag(
      reduction.steps.filter((s) => !known.has(s.key)),
      'other',
    ),
  ]
}

// ---------------------------------------------------------------------------------------------
// Sight reduction

export interface SightForm {
  body: BodyId | null
  limb: Limb
  time: TimeState
  pos: PositionState
  obs: ObservationState
  hs: string
}

/** What a saved sight keeps so it can be reduced again in a fix. */
export interface SightRecord {
  body: BodyId
  utc: string
  dr: LatLonValue
  hs: number
  limb: Limb
  heightOfEyeM: number
  indexErrorMin: number
  temperatureC: number
  pressureHPa: number
  dut1Seconds: number
}

export interface SightOutput {
  reduction: SightReduction
  time: ResolvedTime
  working: WorkingStep[]
  record: SightRecord
}

export function sightInputFromRecord(r: SightRecord): SightInput {
  const input: SightInput = {
    body: r.body,
    utc: new Date(r.utc),
    dr: r.dr,
    sextant: { hs: r.hs, indexErrorMin: r.indexErrorMin, heightOfEyeM: r.heightOfEyeM, limb: r.limb, temperatureC: r.temperatureC, pressureHPa: r.pressureHPa },
  }
  if (r.dut1Seconds) input.dut1Seconds = r.dut1Seconds
  return input
}

/** A stored sight record read back leniently (the log may hold an entry from an older app). */
export function readSightRecord(inputs: Record<string, unknown>): SightRecord | null {
  const r = inputs as Partial<SightRecord>
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  if (typeof r.body !== 'string' || typeof r.utc !== 'string' || Number.isNaN(Date.parse(r.utc))) return null
  if (!r.dr || !num(r.dr.lat) || !num(r.dr.lon) || !num(r.hs) || !num(r.heightOfEyeM)) return null
  return {
    body: r.body as BodyId,
    utc: r.utc,
    dr: { lat: r.dr.lat, lon: r.dr.lon },
    hs: r.hs as number,
    limb: r.limb === 'upper' || r.limb === 'centre' ? r.limb : 'lower',
    heightOfEyeM: r.heightOfEyeM as number,
    indexErrorMin: num(r.indexErrorMin) ? (r.indexErrorMin as number) : 0,
    temperatureC: num(r.temperatureC) ? (r.temperatureC as number) : 10,
    pressureHPa: num(r.pressureHPa) ? (r.pressureHPa as number) : 1010,
    dut1Seconds: num(r.dut1Seconds) ? (r.dut1Seconds as number) : 0,
  }
}

export function limbFor(astro: Astro, body: BodyId, limb: Limb): Limb {
  const kind = astro.bodyKind(body)
  return kind === 'sun' || kind === 'moon' ? limb : 'centre'
}

export function computeSight(astro: Astro, form: SightForm, dut1Seconds: number): CalcResult<SightOutput> {
  const lon = resolveLon(form.pos)
  const hs = parseAngle(form.hs, 'alt')
  const all = combine<{ body: BodyId; time: ResolvedTime; dr: LatLonValue; obs: { heightOfEyeM: number; indexErrorMin: number; temperatureC: number; pressureHPa: number }; hs: number }>({
    body: form.body ? { ok: true, value: form.body } : { ok: false, missing: ['body'] },
    time: resolveTime(form.time, astro, lon.ok ? lon.value : null),
    dr: resolvePosition(form.pos),
    hs: hs.ok ? { ok: true, value: hs.value.deg } : { ok: false, missing: ['hs'] },
    obs: resolveObservation(form.obs),
  })
  if (!all.ok) return incomplete(all)
  const { body, time, dr, obs } = all.value
  const record: SightRecord = {
    body,
    utc: time.utc.toISOString(),
    dr,
    hs: all.value.hs,
    limb: limbFor(astro, body, form.limb),
    ...obs,
    dut1Seconds,
  }
  return attempt(() => {
    const reduction = astro.reduceSight(sightInputFromRecord(record))
    return { reduction, time, working: sightWorking(reduction, time.steps), record }
  })
}

export function sightResults(r: SightReduction): Record<string, NavLogValue> {
  return { hc: r.hc, zn: r.zn, ho: r.ho, interceptNm: r.interceptNm, direction: r.direction, gha: r.gha, dec: r.dec, lha: r.lha, lopLat: r.lop.point.lat, lopLon: r.lop.point.lon }
}

// ---------------------------------------------------------------------------------------------
// Fix from sights

export interface FixSight {
  /** Where it came from: a saved log entry or entered here. */
  source: 'log' | 'new'
  id: string
  record: SightRecord
}

export interface FixForm {
  sights: readonly FixSight[]
  running: boolean
  course: string
  speed: string
}

export interface FixOutput {
  fix: FixFromSightsResult
  working: WorkingStep[]
  /** The fix time: the latest sight's time (lines run to it in a running fix). */
  fixUtc: Date
}

/** Two lines assume 1 nm accuracy each (owner decision 4). */
export const LINE_SIGMA_NM = 1

export function computeFix(astro: Astro, form: FixForm): CalcResult<FixOutput> {
  const missing: InputKey[] = []
  if (form.sights.length < 2) missing.push('sights')
  let courseDeg = 0
  let speedKn = 0
  if (form.running) {
    const c = parseBearing(form.course)
    const s = parseNumber(form.speed, { min: 0, max: 60, unit: /\s*(kn|kts?|knots)$/i })
    if (c.ok) courseDeg = c.value
    else missing.push('course')
    if (s.ok) speedKn = s.value
    else missing.push('speed')
  }
  if (missing.length) return { status: 'incomplete', missing }
  const inputs = form.sights.map((s) => sightInputFromRecord(s.record))
  const fixUtc = new Date(Math.max(...inputs.map((i) => i.utc.getTime())))
  return attempt(() => {
    const fix = astro.fixFromSights(inputs, { lineSigmaNm: LINE_SIGMA_NM, ...(form.running ? { runTo: { utc: fixUtc, courseDeg, speedKn } } : {}) })
    const working: WorkingStep[] = [
      ...fix.reductions.flatMap((r, i) =>
        tag(
          r.steps.filter((s) => ['utc', 'dr', 'ho', 'hc', 'zn', 'intercept', 'interceptPoint'].includes(s.key)).map((s) => ({ ...s, label: `${i + 1}. ${r.name}: ${s.label}` })),
          'lines',
        ),
      ),
      ...tag(
        fix.steps.filter((s) => s.key.startsWith('run')),
        'run',
      ),
      ...tag(
        fix.steps.filter((s) => !s.key.startsWith('run')),
        'fix',
      ),
    ]
    return { fix, working, fixUtc }
  })
}

// ---------------------------------------------------------------------------------------------
// Gyro error: time azimuth (Sun, star, planet) and amplitude

export interface CompassForm {
  compass: string
  variation: string
}

export interface GyroForm {
  body: BodyId | null
  time: TimeState
  pos: PositionState
  gyro: string
  compass: CompassForm
}

export interface GyroOutput {
  check: GyroCheckResult & { azimuth?: { hc: number; zn: number }; amplitude?: { name: string; correctionDeg: number; celestialBearing: number; amplitude: number; event: string; trueAltitude: number; timeAzimuth: number; convention: AmplitudeConvention } }
  time: ResolvedTime
  position: LatLonValue
  working: WorkingStep[]
  gyroBearing: number
  compass: { compassBearing: number; variationDeg: number } | null
}

function resolveCompass(form: CompassForm): Resolved<{ compassBearing: number; variationDeg: number } | null> {
  const c = form.compass.trim()
  const v = form.variation.trim()
  if (c === '' && v === '') return { ok: true, value: null }
  const cb = parseBearing(c)
  const vr = parseVariation(v)
  const missing: InputKey[] = []
  if (!cb.ok) missing.push('compass')
  if (!vr.ok) missing.push('variation')
  return missing.length || !cb.ok || !vr.ok ? { ok: false, missing } : { ok: true, value: { compassBearing: cb.value, variationDeg: vr.value } }
}

function resolveGyroCommon(astro: Astro, form: GyroForm) {
  const lon = resolveLon(form.pos)
  const gyro = parseBearing(form.gyro)
  return combine<{ body: BodyId; time: ResolvedTime; position: LatLonValue; gyro: number; compass: { compassBearing: number; variationDeg: number } | null }>({
    body: form.body ? { ok: true, value: form.body } : { ok: false, missing: ['body'] },
    time: resolveTime(form.time, astro, lon.ok ? lon.value : null),
    position: combine<{ lat: number; lon: number }>({ lat: resolveLat(form.pos), lon }),
    gyro: gyro.ok ? { ok: true, value: gyro.value } : { ok: false, missing: ['gyro'] },
    compass: resolveCompass(form.compass),
  })
}

function gyroWorking(time: ResolvedTime, first: { steps: readonly Step[]; group: string }, check: GyroCheckResult): WorkingStep[] {
  return [...tag(time.steps, 'time'), ...tag(first.steps, first.group), ...tag(check.gyro.steps, 'gyro'), ...tag(check.compass?.steps ?? [], 'compass')]
}

export function computeTimeAzimuthGyro(astro: Astro, form: GyroForm, dut1Seconds: number): CalcResult<GyroOutput> {
  const all = resolveGyroCommon(astro, form)
  if (!all.ok) return incomplete(all)
  const { body, time, position, gyro, compass } = all.value
  return attempt(() => {
    const check = astro.gyroErrorByTimeAzimuth({
      body,
      utc: time.utc,
      lat: position.lat,
      lon: position.lon,
      gyroBearing: gyro,
      ...(compass ? { compass } : {}),
      ...(dut1Seconds ? { dut1Seconds } : {}),
    })
    return {
      check: { ...check, azimuth: { hc: check.azimuth.hc, zn: check.azimuth.zn } },
      time,
      position,
      working: gyroWorking(time, { steps: check.azimuth.steps, group: 'azimuth' }, check),
      gyroBearing: gyro,
      compass,
    }
  })
}

export interface AmplitudeForm extends GyroForm {
  event: 'rising' | 'setting'
  convention: AmplitudeConvention
  hoe: string
}

export function computeAmplitudeGyro(astro: Astro, form: AmplitudeForm, dut1Seconds: number): CalcResult<GyroOutput> {
  const all = resolveGyroCommon(astro, form)
  // The height of eye is needed for the visible-horizon correction only.
  const hoe = form.convention === 'celestial' ? ({ ok: true, value: undefined } as const) : resolveHoe(form.hoe)
  if (!all.ok || !hoe.ok) return { status: 'incomplete', missing: [...(all.ok ? [] : all.missing), ...(hoe.ok ? [] : hoe.missing)] }
  const { body, time, position, gyro, compass } = all.value
  return attempt(() => {
    const check = astro.gyroErrorByAmplitude({
      body,
      utc: time.utc,
      lat: position.lat,
      lon: position.lon,
      event: form.event,
      convention: form.convention,
      ...(hoe.value !== undefined ? { heightOfEyeM: hoe.value } : {}),
      gyroBearing: gyro,
      ...(compass ? { compass } : {}),
      ...(dut1Seconds ? { dut1Seconds } : {}),
    })
    const a = check.amplitude
    return {
      check: {
        ...check,
        amplitude: {
          name: a.name,
          correctionDeg: a.correctionDeg,
          celestialBearing: a.celestialBearing,
          amplitude: a.amplitude,
          event: a.event,
          trueAltitude: a.trueAltitude,
          timeAzimuth: a.timeAzimuth,
          convention: a.convention,
        },
      },
      time,
      position,
      working: gyroWorking(time, { steps: a.steps, group: 'amplitude' }, check),
      gyroBearing: gyro,
      compass,
    }
  })
}

export function gyroResults(out: GyroOutput): Record<string, NavLogValue> {
  const c = out.check
  const r: Record<string, NavLogValue> = {
    trueBearing: c.trueBearing,
    gyroBearing: out.gyroBearing,
    gyroErrorDeg: c.gyro.errorDeg,
    gyroErrorName: c.gyro.name,
  }
  if (c.azimuth) r.altitude = c.azimuth.hc
  if (c.amplitude) {
    r.amplitudeName = c.amplitude.name
    r.correctionDeg = c.amplitude.correctionDeg
    r.celestialBearing = c.amplitude.celestialBearing
    r.convention = c.amplitude.convention
    r.event = c.amplitude.event
  }
  if (c.compass && out.compass) {
    r.compassBearing = out.compass.compassBearing
    r.variationDeg = out.compass.variationDeg
    r.compassErrorDeg = c.compass.compassErrorDeg
    r.deviationDeg = c.compass.deviationDeg
  }
  return r
}
