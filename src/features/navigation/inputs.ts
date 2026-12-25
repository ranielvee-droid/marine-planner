/**
 * The shared inputs of the navigation tools (time, position, sextant conditions) as typed text, and
 * their resolution into what the core takes. Resolution never throws: it returns the value, or the
 * list of fields still missing or unreadable, which the result panel names in its incomplete state.
 */
import type { Settings } from '@/domain/settings'
import type { Ymd } from '@/domain/types'
import { isValidYmd } from '@/domain/ymd'
import type { Step } from '@/lib/astro'

import type { Astro } from './astro'
import { parseAngle, parseChronometerError, parseClock, parseIndexError, parseNumber, parseZoneDescription, signedCoordinate } from './parse'

export type NavSettings = Settings['navigation']
export type TimeMode = NavSettings['timeMode']

/** A field the result still needs, in the order the form shows them. */
export type InputKey =
  | 'body'
  | 'date'
  | 'clock'
  | 'zd'
  | 'chrono'
  | 'lat'
  | 'lon'
  | 'hs'
  | 'hoe'
  | 'ie'
  | 'temp'
  | 'pressure'
  | 'gyro'
  | 'compass'
  | 'variation'
  | 'sights'
  | 'course'
  | 'speed'
  | 'range1'
  | 'bearing1'
  | 'range2'
  | 'bearing2'
  | 'interval'
  | 'trialAfter'
  | 'minCpa'
  | 'depth'
  | 'tide'
  | 'draught'
  | 'cb'
  | 'allowance'
  | 'minUkc'
  | 'firstTime'
  | 'firstHeight'
  | 'secondTime'
  | 'secondHeight'
  | 'wanted'
  | 'wantedTime'
  | 'wantedHeight'
  | 'fromLat'
  | 'fromLon'
  | 'toLat'
  | 'toLon'
  | 'leg'

export type Resolved<T> = { ok: true; value: T } | { ok: false; missing: InputKey[] }

export function combine<T extends Record<string, unknown>>(parts: { [K in keyof T]: Resolved<T[K]> }): Resolved<T> {
  const missing: InputKey[] = []
  const value: Partial<T> = {}
  for (const key of Object.keys(parts) as (keyof T)[]) {
    const part = parts[key]
    if (part.ok) value[key] = part.value
    else missing.push(...part.missing)
  }
  return missing.length ? { ok: false, missing: [...new Set(missing)] } : { ok: true, value: value as T }
}

// ---------------------------------------------------------------------------------------------
// Time

export interface TimeState {
  mode: TimeMode
  /** The calendar date of the time entered, in that time's own reckoning. */
  date: Ymd | null
  clock: string
  /** Zone description (zone time only). */
  zd: string
  /** Chronometer error in seconds, fast + (UTC only; optional). */
  chrono: string
}

export interface ResolvedTime {
  utc: Date
  /** Conversion steps (zone time, LMT or the chronometer error); empty for a plain UTC entry. */
  steps: Step[]
}

/** ZD from the ship's clock offset (UTC = ZT + ZD, so ZD = −offset). */
export function zdFromOffset(offsetMinutes: number): number {
  return -offsetMinutes / 60
}

export function initialTime(nav: NavSettings, zoneOffsetMinutes: number, today: Ymd, astroZd: (zd: number) => string): TimeState {
  return { mode: nav.timeMode, date: today, clock: '', zd: astroZd(zdFromOffset(zoneOffsetMinutes)), chrono: '' }
}

function civilOf(date: Ymd, seconds: number) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const hour = Math.floor(seconds / 3600)
  const minute = Math.floor((seconds % 3600) / 60)
  return { year: y, month: m, day: d, hour, minute, second: seconds - hour * 3600 - minute * 60 }
}

/** UTC from the time as entered. `lon` (east +) is needed for LMT. */
export function resolveTime(state: TimeState, astro: Astro, lon: number | null): Resolved<ResolvedTime> {
  const missing: InputKey[] = []
  const date = state.date && isValidYmd(state.date) ? state.date : null
  if (!date) missing.push('date')
  const clock = parseClock(state.clock)
  if (!clock.ok) missing.push('clock')
  let zd: number | null = null
  if (state.mode === 'zone') {
    const z = parseZoneDescription(state.zd)
    if (z.ok) zd = z.value
    else missing.push('zd')
  }
  if (state.mode === 'lmt' && lon === null) missing.push('lon')
  let chrono = 0
  if (state.mode === 'utc' && state.chrono.trim() !== '') {
    const c = parseChronometerError(state.chrono)
    if (c.ok) chrono = c.value
    else missing.push('chrono')
  }
  if (missing.length || !date || !clock.ok) return { ok: false, missing }
  const civil = civilOf(date, clock.value)
  try {
    if (state.mode === 'zone' && zd !== null) return { ok: true, value: astro.zoneTimeToUtc(civil, zd) }
    if (state.mode === 'lmt' && lon !== null) return { ok: true, value: astro.lmtToUtc(civil, lon) }
    const reading = new Date(Date.UTC(civil.year, civil.month - 1, civil.day, civil.hour, civil.minute) + civil.second * 1000)
    if (chrono !== 0) return { ok: true, value: astro.chronometerToUtc(reading, chrono) }
    return { ok: true, value: { utc: reading, steps: [] } }
  } catch {
    return { ok: false, missing: ['date'] }
  }
}

/** The time "now" in the mode's own reckoning, as date and clock text, for the "Use the time now" action. */
export function nowIn(state: TimeState, lon: number | null, now: Date = new Date()): { date: Ymd; seconds: number } {
  let ms = Math.floor(now.getTime() / 1000) * 1000
  if (state.mode === 'zone') {
    const z = parseZoneDescription(state.zd)
    if (z.ok) ms -= z.value * 3_600_000
  }
  if (state.mode === 'lmt' && lon !== null) ms += (lon / 15) * 3_600_000
  const d = new Date(ms)
  const date = d.toISOString().slice(0, 10)
  return { date, seconds: d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds() }
}

// ---------------------------------------------------------------------------------------------
// Position

export interface PositionState {
  lat: string
  latHem: 'N' | 'S'
  lon: string
  lonHem: 'E' | 'W'
}

export interface LatLonValue {
  lat: number
  lon: number
}

export function initialPosition(nav: NavSettings, formatDM: (deg: number) => string): PositionState {
  const dr = nav.lastDr
  if (!dr) return { lat: '', latHem: 'N', lon: '', lonHem: 'E' }
  return { lat: formatDM(Math.abs(dr.lat)), latHem: dr.lat < 0 ? 'S' : 'N', lon: formatDM(Math.abs(dr.lon)), lonHem: dr.lon < 0 ? 'W' : 'E' }
}

/** The UTC the time fields give, as soon as they are complete: the rest of the form may still be empty or refused. */
export function utcUsed(astro: Astro, state: TimeState, lon: number | null): string | null {
  const time = resolveTime(state, astro, lon)
  return time.ok ? astro.formatUtc(time.value.utc) : null
}

export function resolveLat(state: PositionState): Resolved<number> {
  const p = parseAngle(state.lat, 'lat')
  return p.ok ? { ok: true, value: signedCoordinate(p.value, state.latHem) } : { ok: false, missing: ['lat'] }
}

export function resolveLon(state: PositionState): Resolved<number> {
  const p = parseAngle(state.lon, 'lon')
  return p.ok ? { ok: true, value: signedCoordinate(p.value, state.lonHem) } : { ok: false, missing: ['lon'] }
}

export function resolvePosition(state: PositionState): Resolved<LatLonValue> {
  return combine<{ lat: number; lon: number }>({ lat: resolveLat(state), lon: resolveLon(state) })
}

// ---------------------------------------------------------------------------------------------
// Sextant conditions

export interface ObservationState {
  hoe: string
  ie: string
  temp: string
  pressure: string
}

export interface ObservationValue {
  heightOfEyeM: number
  indexErrorMin: number
  temperatureC: number
  pressureHPa: number
}

export function initialObservation(nav: NavSettings): ObservationState {
  return {
    hoe: nav.heightOfEyeM === null ? '' : String(nav.heightOfEyeM),
    ie: nav.indexErrorMin.toFixed(1),
    temp: String(nav.temperatureC),
    pressure: String(nav.pressureHPa),
  }
}

export const HOE_LIMITS = { min: 0, max: 100 } as const
export const TEMP_LIMITS = { min: -60, max: 60 } as const
export const PRESSURE_LIMITS = { min: 800, max: 1100 } as const

export function resolveHoe(text: string): Resolved<number> {
  const p = parseNumber(text, { ...HOE_LIMITS, unit: /\s*m$/i })
  return p.ok ? { ok: true, value: p.value } : { ok: false, missing: ['hoe'] }
}

export function resolveObservation(state: ObservationState): Resolved<ObservationValue> {
  const ie = parseIndexError(state.ie)
  const temp = parseNumber(state.temp, { ...TEMP_LIMITS, unit: /\s*°?\s*c$/i })
  const pressure = parseNumber(state.pressure, { ...PRESSURE_LIMITS, unit: /\s*(hpa|mb|mbar)$/i })
  return combine<{ heightOfEyeM: number; indexErrorMin: number; temperatureC: number; pressureHPa: number }>({
    heightOfEyeM: resolveHoe(state.hoe),
    // An empty index error is nil.
    indexErrorMin: state.ie.trim() === '' ? { ok: true, value: 0 } : ie.ok ? { ok: true, value: ie.value } : { ok: false, missing: ['ie'] },
    temperatureC: temp.ok ? { ok: true, value: temp.value } : { ok: false, missing: ['temp'] },
    pressureHPa: pressure.ok ? { ok: true, value: pressure.value } : { ok: false, missing: ['pressure'] },
  })
}

/** Longitude (east +) once it reads, else null (for LMT and "the time now"). */
export function lonOrNull(state: PositionState): number | null {
  const r = resolveLon(state)
  return r.ok ? r.value : null
}

/** A typed angle in the tidy form the fields show after blur (`35° 12.4′`), or the text as it is. */
export function tidyAngle(text: string, kind: 'lat' | 'lon' | 'alt', formatDM: (deg: number) => string): string {
  const p = parseAngle(text, kind)
  return p.ok ? formatDM(Math.abs(p.value.deg)) : text
}

/** A demo position ({ text, hemisphere }) as the position fields hold it. */
export function demoPosition(
  lat: { text: string; hemisphere: string },
  lon: { text: string; hemisphere: string },
  formatDM: (deg: number) => string,
): PositionState {
  return {
    lat: tidyAngle(lat.text, 'lat', formatDM),
    latHem: lat.hemisphere === 'S' ? 'S' : 'N',
    lon: tidyAngle(lon.text, 'lon', formatDM),
    lonHem: lon.hemisphere === 'W' ? 'W' : 'E',
  }
}
