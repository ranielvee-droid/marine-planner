/**
 * The noon sight: when the Sun crosses the ship's meridian (the ship may be moving), what the sextant should read
 * then, and the latitude from what it did read.
 */
import { AstroInputError, assertFinite, assertLatitude, formatDM, formatDec, formatHourAngle, formatLat, formatLon, norm180, norm360 } from './angles'
import { bodyPosition, type BodyPosition } from './almanac'
import { correctAltitude, type AltitudeCorrectionResult } from './corrections'
import { latitudeByMeridianAltitude, movePosition, type LatLon } from './sightReduction'
import { step, type Step } from './steps'
import { formatUtc } from './time'

export interface NoonInput {
  /** The DR position and its time; the nearest noon (within 12 h) is found. */
  utc: Date
  dr: LatLon
  /** Course and speed made good; stopped without them. */
  course?: number
  speed?: number
  limb: 'lower' | 'upper'
  heightOfEyeM: number
  indexErrorMin?: number
  temperatureC?: number
  pressureHPa?: number
  /** The sextant altitude at noon; without it only the forecast is made. */
  hs?: number
  /** Where the Sun bore at noon; without it the DR decides. */
  bearing?: 'N' | 'S'
  dut1Seconds?: number
}

export interface NoonResult {
  /** Local apparent noon. */
  utc: Date
  drAtNoon: LatLon
  sun: BodyPosition
  bearing: 'N' | 'S'
  /** What the sextant should show if the DR is right. */
  expectedHs: number
  /** The Sun moves this many minutes of arc in the first 5 minutes from noon: how flat the top is. */
  fallIn5Min: number
  lat: number | null
  correction: AltitudeCorrectionResult | null
  /** The noon latitude minus the DR's, minutes of arc (north +). */
  latDifferenceMin: number | null
  steps: Step[]
  warnings: string[]
}

export function noonSight(input: NoonInput): NoonResult {
  assertLatitude(input.dr.lat)
  assertFinite(input.dr.lon, 'longitude')
  const speed = input.speed ?? 0
  const course = input.course ?? 0
  const opts = input.dut1Seconds === undefined ? {} : { dut1Seconds: input.dut1Seconds }
  const t0 = input.utc.getTime()
  const drAt = (ms: number): LatLon => (speed ? movePosition(input.dr, course, (speed * (ms - t0)) / 3_600_000) : input.dr)
  let t = t0
  for (let i = 0; i < 10; i++) {
    const lha = norm180(bodyPosition('sun', new Date(t), opts).gha + drAt(t).lon)
    t -= (lha / 15) * 3_600_000
    if (Math.abs(lha) < 1e-6) break
  }
  // To the whole second: the Sun moves 0.25′ of longitude and nothing in altitude in that time.
  const utc = new Date(Math.round(t / 1000) * 1000)
  const dr = drAt(t)
  const sun = bodyPosition('sun', utc, opts)
  const warnings: string[] = []
  const apart = dr.lat - sun.dec
  const bearing = input.bearing ?? (apart >= 0 ? 'S' : 'N')
  const altitude = 90 - Math.abs(apart)
  if (altitude < 0) throw new AstroInputError('the Sun does not rise above the horizon at noon in this latitude')
  if (altitude > 85) warnings.push('The Sun passes almost overhead: its bearing swings from east to west in minutes, so the noon latitude is hard to observe.')
  if (Math.abs(apart) < 2 && !input.bearing) warnings.push('Your latitude and the declination are nearly the same. Check whether the Sun bore north or south at noon.')

  const conditions = {
    body: 'sun' as const,
    limb: input.limb,
    heightOfEyeM: input.heightOfEyeM,
    sdMin: sun.sdMin!,
    hpMin: sun.hpMin!,
    ...(input.indexErrorMin === undefined ? {} : { indexErrorMin: input.indexErrorMin }),
    ...(input.temperatureC === undefined ? {} : { temperatureC: input.temperatureC }),
    ...(input.pressureHPa === undefined ? {} : { pressureHPa: input.pressureHPa }),
  }
  // The sextant reading whose correction gives the expected altitude.
  let expectedHs = Math.min(90, altitude)
  for (let i = 0; i < 6; i++) expectedHs = Math.max(-0.9, Math.min(90, expectedHs + altitude - correctAltitude({ ...conditions, hs: expectedHs }).ho))
  const at5 = (() => {
    const p = bodyPosition('sun', new Date(t + 300_000), opts)
    const d = drAt(t + 300_000)
    const rad = Math.PI / 180
    return Math.asin(Math.sin(d.lat * rad) * Math.sin(p.dec * rad) + Math.cos(d.lat * rad) * Math.cos(p.dec * rad) * Math.cos((p.gha + d.lon) * rad)) / rad
  })()

  const steps: Step[] = []
  if (speed) steps.push(step('noonDr', `DR run to noon, ${speed} kn on ${String(Math.round(norm360(course))).padStart(3, '0')}°`, `${formatLat(dr.lat)}  ${formatLon(dr.lon)}`))
  steps.push(
    step('gha', 'GHA Sun at noon', formatHourAngle(sun.gha), sun.gha, 'deg'),
    step('lha', 'LHA = GHA + longitude (E +): on the meridian', formatHourAngle(norm360(sun.gha + dr.lon)), norm360(sun.gha + dr.lon), 'deg'),
    step('utc', 'Local apparent noon', formatUtc(utc)),
    step('dec', 'Declination', formatDec(sun.dec), sun.dec, 'deg'),
    step('expected', 'Expected altitude = 90° − |L − d|', formatDM(altitude), altitude, 'deg'),
    step('expectedHs', 'Expected sextant altitude', formatDM(expectedHs), expectedHs, 'deg'),
  )
  if (input.hs === undefined) return { utc, drAtNoon: dr, sun, bearing, expectedHs, fallIn5Min: (altitude - at5) * 60, lat: null, correction: null, latDifferenceMin: null, steps, warnings }

  const correction = correctAltitude({ ...conditions, hs: input.hs })
  const result = latitudeByMeridianAltitude({ ho: correction.ho, dec: sun.dec, bearing })
  const diff = (result.lat - dr.lat) * 60
  if (Math.abs(diff) > 30) warnings.push('The noon latitude is more than 30′ from the DR. Check the altitude, the limb and whether the Sun bore north or south.')
  return {
    utc,
    drAtNoon: dr,
    sun,
    bearing,
    expectedHs,
    fallIn5Min: (altitude - at5) * 60,
    lat: result.lat,
    correction,
    latDifferenceMin: diff,
    steps: [...steps, ...correction.steps, ...result.steps.filter((s) => s.key !== 'dec' && s.key !== 'ho')],
    warnings: [...warnings, ...correction.warnings, ...result.warnings],
  }
}
