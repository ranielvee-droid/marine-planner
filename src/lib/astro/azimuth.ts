/**
 * Azimuths and compass checks: time azimuth, amplitude, gyro error, compass error and deviation.
 *
 * Methods (docs/navigation/method.md, "Azimuth and gyro error"):
 * - Time azimuth: the true azimuth of the body at the UT of the bearing, from LHA, Dec and the
 *   latitude, with the same formula as sight reduction (sightReduction.computeHcZn).
 * - Amplitude: the angle between the body and the east (rising) or west (setting) point when its
 *   centre is on the celestial horizon (true altitude 0°): sin A = sin d / cos L. Named E (rising)
 *   or W (setting), then N or S like the declination; e.g. "E 12.3° N" = true bearing 077.7°.
 * - Visible-horizon observations: the Sun is usually observed when its lower limb is about half a
 *   diameter above the visible horizon, which puts its centre within a few arc-minutes of the
 *   celestial horizon at ordinary heights of eye. Rather than ignore the difference, the bearing
 *   for the actual true altitude h of the centre is computed with
 *   cos Z = (sin d − sin L · sin h) / (cos L · cos h), and the difference from the amplitude is
 *   shown as a correction step. See AmplitudeConvention.
 * - Gyro error = true bearing − gyro bearing, named LOW when the gyro reads less than true
 *   (true > gyro) and HIGH when it reads more.
 * - Compass error = true − compass, named E when true is greater; deviation = compass error −
 *   variation (variation east positive).
 */
import { bodyPosition, type AlmanacOptions, type BodyId, type BodyPosition } from './almanac'
import {
  AstroInputError,
  acosd,
  assertFinite,
  assertLatitude,
  asind,
  cosd,
  formatBearing,
  formatDM,
  formatDec,
  formatHourAngle,
  formatLat,
  norm180,
  norm360,
  sind,
} from './angles'
import { dipMin, parallaxInAltitudeMin, refractionMin } from './corrections'
import { computeHcZn } from './sightReduction'
import { step, type Step } from './steps'
import { formatUtc } from './time'

// ---------------------------------------------------------------------------------------------
// Time azimuth

export interface TimeAzimuthInput {
  body: BodyId
  utc: Date
  lat: number
  /** East positive. */
  lon: number
  dut1Seconds?: number
}

export interface TimeAzimuthResult {
  /** True azimuth, degrees [0, 360). */
  zn: number
  /** Calculated (true, geocentric) altitude of the centre, degrees. */
  hc: number
  lha: number
  position: BodyPosition
  steps: Step[]
  warnings: string[]
}

function almanacOpts(dut1Seconds: number | undefined): AlmanacOptions {
  return dut1Seconds !== undefined ? { dut1Seconds } : {}
}

/** True azimuth of a body at a time and position (the "time azimuth" method). */
export function timeAzimuth(input: TimeAzimuthInput): TimeAzimuthResult {
  assertLatitude(input.lat)
  assertFinite(input.lon, 'longitude')
  const pos = bodyPosition(input.body, input.utc, almanacOpts(input.dut1Seconds))
  const lha = norm360(pos.gha + input.lon)
  const tri = computeHcZn(input.lat, pos.dec, lha)
  const warnings = [...tri.warnings]
  if (tri.hc > 30) warnings.push('Body higher than 30°: a small error in the bearing line-up gives a larger azimuth error; prefer low bodies for compass checks.')
  if (tri.hc < -1) warnings.push('The body is below the horizon at this time and place.')
  const steps: Step[] = [
    step('utc', 'UT of bearing', formatUtc(input.utc)),
    step('gha', `GHA ${pos.name}`, formatHourAngle(pos.gha), pos.gha, 'deg'),
    step('dec', `Dec ${pos.name}`, formatDec(pos.dec), pos.dec, 'deg'),
    step('lha', 'LHA = GHA + longitude (east +)', formatHourAngle(lha), lha, 'deg'),
    step('lat', 'Latitude', formatLat(input.lat), input.lat, 'deg'),
    ...tri.steps,
  ]
  return { zn: tri.zn, hc: tri.hc, lha, position: pos, steps, warnings }
}

// ---------------------------------------------------------------------------------------------
// Amplitude

export type RiseSet = 'rising' | 'setting'

export interface AmplitudeResult {
  /** Amplitude A in degrees (0–90), always positive; named by `name`. */
  amplitude: number
  /** "E 12.3° N" style naming. */
  name: string
  /** True bearing of the body's centre on the celestial horizon. */
  trueBearing: number
  steps: Step[]
  warnings: string[]
}

/** True amplitude (centre on the celestial horizon) from latitude and declination: sin A = sin d / cos L. */
export function amplitude(input: { lat: number; dec: number; event: RiseSet }): AmplitudeResult {
  const { lat, dec, event } = input
  assertLatitude(lat)
  assertLatitude(dec, 'declination')
  const warnings: string[] = []
  const sinA = sind(dec) / cosd(lat)
  if (!Number.isFinite(sinA) || Math.abs(sinA) > 1) {
    throw new AstroInputError('the body does not rise or set at this latitude (circumpolar or always below the horizon)')
  }
  if (Math.abs(lat) > 60) warnings.push('Latitude above 60°: the body rises at a shallow angle; the amplitude bearing is sensitive to the timing.')
  const a = Math.abs(asind(sinA))
  const north = dec >= 0
  const prefix = event === 'rising' ? 'E' : 'W'
  const suffix = north ? 'N' : 'S'
  let trueBearing: number
  if (event === 'rising') trueBearing = north ? 90 - a : 90 + a
  else trueBearing = north ? 270 + a : 270 - a
  trueBearing = norm360(trueBearing)
  const name = `${prefix} ${a.toFixed(1)}° ${suffix}`
  const steps = [
    step('lat', 'Latitude L', formatLat(lat), lat, 'deg'),
    step('dec', 'Declination d', formatDec(dec), dec, 'deg'),
    step('sinA', 'sin A = sin d ÷ cos L', Math.abs(sinA).toFixed(5), sinA, 'ratio'),
    step('amplitude', `Amplitude (${event === 'rising' ? 'rising: E' : 'setting: W'}, named like d)`, name, a, 'deg'),
    step('trueBearing', 'True bearing', formatBearing(trueBearing), trueBearing, 'deg'),
  ]
  return { amplitude: a, name, trueBearing, steps, warnings }
}

/**
 * Where the body's centre is when the bearing is taken.
 * - 'celestial': the centre on the celestial horizon (true altitude 0°): the textbook amplitude.
 * - 'lowerLimbHalfDiameter': the Sun's (or Moon's) lower limb about half a diameter above the
 *   visible horizon, so the centre is 2 × SD above it. The usual bridge practice for the Sun.
 * - 'centreOnVisible': the centre on the visible horizon.
 * - 'lowerLimbOnVisible': the lower limb touching the visible horizon.
 * For the three visible-horizon cases the true altitude of the centre is worked out
 * (− dip − refraction + parallax) and the bearing found for that altitude.
 */
export type AmplitudeConvention = 'celestial' | 'lowerLimbHalfDiameter' | 'centreOnVisible' | 'lowerLimbOnVisible'

export interface AmplitudeObservationInput {
  body: BodyId
  /** UT of the bearing (for the declination, SD and HP; and the time-azimuth cross-check). */
  utc: Date
  lat: number
  /** East positive; used for the event (rising/setting) and the time-azimuth cross-check. */
  lon: number
  /** Default 'celestial'. */
  convention?: AmplitudeConvention
  /** Height of eye in metres, needed for the visible-horizon conventions. */
  heightOfEyeM?: number
  /** Override; otherwise inferred from LHA (180–360° = east of the meridian = rising). */
  event?: RiseSet
  temperatureC?: number
  pressureHPa?: number
  dut1Seconds?: number
}

export interface AmplitudeObservationResult extends AmplitudeResult {
  event: RiseSet
  convention: AmplitudeConvention
  /** Amplitude bearing for the celestial horizon (before the visible-horizon correction). */
  celestialBearing: number
  /** Bearing − celestialBearing, degrees (0 for 'celestial'). */
  correctionDeg: number
  /** True altitude of the centre assumed, degrees. */
  trueAltitude: number
  /** Time azimuth at the given UT and position, for comparison. */
  timeAzimuth: number
  position: BodyPosition
}

/** Amplitude for a body observed at a UT, with the chosen horizon convention applied. */
export function amplitudeObservation(input: AmplitudeObservationInput): AmplitudeObservationResult {
  assertLatitude(input.lat)
  assertFinite(input.lon, 'longitude')
  const convention = input.convention ?? 'celestial'
  const pos = bodyPosition(input.body, input.utc, almanacOpts(input.dut1Seconds))
  const lha = norm360(pos.gha + input.lon)
  const event: RiseSet = input.event ?? (lha > 180 ? 'rising' : 'setting')
  const base = amplitude({ lat: input.lat, dec: pos.dec, event })
  const steps: Step[] = [step('utc', 'UT of bearing', formatUtc(input.utc)), ...base.steps]
  const warnings = [...base.warnings]

  let trueAltitude = 0
  let bearing = base.trueBearing
  if (convention !== 'celestial') {
    if (input.heightOfEyeM === undefined) throw new AstroInputError('height of eye is required for a visible-horizon amplitude')
    const sd = pos.sdMin ?? 0
    if ((convention === 'lowerLimbHalfDiameter' || convention === 'lowerLimbOnVisible') && pos.sdMin === undefined) {
      throw new AstroInputError('limb conventions apply to the Sun and Moon only')
    }
    const centreAboveVisibleMin = convention === 'lowerLimbHalfDiameter' ? 2 * sd : convention === 'lowerLimbOnVisible' ? sd : 0
    const dip = dipMin(input.heightOfEyeM)
    const apparent = (centreAboveVisibleMin - dip) / 60
    const refr = refractionMin(apparent, input.temperatureC ?? 10, input.pressureHPa ?? 1010)
    const hpMin = pos.kind === 'star' ? 0 : (pos.hpMin ?? 0)
    const par = parallaxInAltitudeMin(hpMin, apparent - refr / 60)
    trueAltitude = apparent + (-refr + par) / 60
    const cosZ = (sind(pos.dec) - sind(input.lat) * sind(trueAltitude)) / (cosd(input.lat) * cosd(trueAltitude))
    const z = acosd(cosZ)
    bearing = event === 'rising' ? z : 360 - z
    const correctionDeg = norm180(bearing - base.trueBearing)
    steps.push(
      step(
        'convention',
        'Observed with',
        convention === 'lowerLimbHalfDiameter'
          ? 'lower limb half a diameter above the visible horizon (centre 2 × SD above it)'
          : convention === 'lowerLimbOnVisible'
            ? 'lower limb on the visible horizon (centre SD above it)'
            : 'centre on the visible horizon',
      ),
      step('centreVisible', 'Centre above the visible horizon', `${centreAboveVisibleMin.toFixed(1)}′`, centreAboveVisibleMin, 'arcmin'),
      step('dip', `Dip (1.76′√h, h = ${input.heightOfEyeM.toFixed(1)} m)`, `-${dip.toFixed(1)}′`, -dip, 'arcmin'),
      step('refraction', 'Refraction (Bennett)', `-${refr.toFixed(1)}′`, -refr, 'arcmin'),
      step('parallax', 'Parallax', `+${par.toFixed(1)}′`, par, 'arcmin'),
      step('trueAltitude', 'True altitude of the centre h', formatDM(trueAltitude), trueAltitude, 'deg'),
      step('cosZ', 'cos Z = (sin d − sin L·sin h) ÷ (cos L·cos h)', cosZ.toFixed(5), cosZ, 'ratio'),
      step('correction', 'Correction to the amplitude bearing', `${correctionDeg >= 0 ? '+' : '-'}${Math.abs(correctionDeg).toFixed(2)}°`, correctionDeg, 'deg'),
      step('bearing', 'True bearing at the observed altitude', formatBearing(bearing), bearing, 'deg'),
    )
  }
  const tri = computeHcZn(input.lat, pos.dec, lha)
  steps.push(step('timeAzimuthCheck', 'Cross-check: time azimuth at this UT', formatBearing(tri.zn), tri.zn, 'deg'))
  if (tri.hc > 2 || tri.hc < -2) warnings.push(`At this UT and position the body is ${tri.hc.toFixed(1)}° from the horizon, not rising or setting: check the time, position or body.`)
  return {
    ...base,
    trueBearing: bearing,
    steps,
    warnings,
    event,
    convention,
    celestialBearing: base.trueBearing,
    correctionDeg: norm180(bearing - base.trueBearing),
    trueAltitude,
    timeAzimuth: tri.zn,
    position: pos,
  }
}

// ---------------------------------------------------------------------------------------------
// Gyro error, compass error, deviation

export interface GyroErrorResult {
  /** True − gyro, degrees in (−180, 180]. Positive = gyro reads LOW. */
  errorDeg: number
  name: 'HIGH' | 'LOW' | 'NIL'
  /** "1.2° LOW" */
  text: string
  steps: Step[]
  warnings: string[]
}

/** Gyro error = true bearing − gyro bearing; LOW if the gyro reads less than true, HIGH if more. */
export function gyroError(input: { trueBearing: number; gyroBearing: number }): GyroErrorResult {
  assertFinite(input.trueBearing, 'true bearing')
  assertFinite(input.gyroBearing, 'gyro bearing')
  const err = norm180(input.trueBearing - input.gyroBearing)
  const rounded = Number(err.toFixed(1))
  const name: GyroErrorResult['name'] = rounded === 0 ? 'NIL' : err > 0 ? 'LOW' : 'HIGH'
  const text = name === 'NIL' ? 'NIL' : `${Math.abs(err).toFixed(1)}° ${name}`
  const warnings: string[] = []
  if (Math.abs(err) > 3) warnings.push('Gyro error over 3°: re-check the bearing, the time and the body before acting on it.')
  return {
    errorDeg: err,
    name,
    text,
    steps: [
      step('trueBearing', 'True bearing (computed)', formatBearing(input.trueBearing), input.trueBearing, 'deg'),
      step('gyroBearing', 'Gyro bearing (observed)', formatBearing(input.gyroBearing), input.gyroBearing, 'deg'),
      step('gyroError', 'Gyro error = true − gyro (gyro less than true: LOW)', text, err, 'deg'),
    ],
    warnings,
  }
}

export interface CompassErrorResult {
  /** True − compass, degrees; positive = EAST. */
  compassErrorDeg: number
  /** Compass error − variation, degrees; positive = EAST. */
  deviationDeg: number
  magneticBearing: number
  compassErrorText: string
  deviationText: string
  steps: Step[]
}

function nameEastWest(deg: number): string {
  const r = Number(Math.abs(deg).toFixed(1))
  return r === 0 ? 'NIL' : `${r.toFixed(1)}° ${deg > 0 ? 'E' : 'W'}`
}

/** Magnetic compass error and deviation from a true bearing, the compass bearing and the variation (east +). */
export function compassError(input: { trueBearing: number; compassBearing: number; variationDeg: number }): CompassErrorResult {
  assertFinite(input.trueBearing, 'true bearing')
  assertFinite(input.compassBearing, 'compass bearing')
  assertFinite(input.variationDeg, 'variation')
  if (Math.abs(input.variationDeg) > 180) throw new AstroInputError('variation must be within ±180°')
  const ce = norm180(input.trueBearing - input.compassBearing)
  const magnetic = norm360(input.trueBearing - input.variationDeg)
  const dev = norm180(ce - input.variationDeg)
  return {
    compassErrorDeg: ce,
    deviationDeg: dev,
    magneticBearing: magnetic,
    compassErrorText: nameEastWest(ce),
    deviationText: nameEastWest(dev),
    steps: [
      step('trueBearing', 'True bearing', formatBearing(input.trueBearing), input.trueBearing, 'deg'),
      step('variation', 'Variation (from the chart)', nameEastWest(input.variationDeg), input.variationDeg, 'deg'),
      step('magneticBearing', 'Magnetic bearing = true − variation (east +)', formatBearing(magnetic), magnetic, 'deg'),
      step('compassBearing', 'Compass bearing (observed)', formatBearing(input.compassBearing), input.compassBearing, 'deg'),
      step('compassError', 'Compass error = true − compass (true greater: E)', nameEastWest(ce), ce, 'deg'),
      step('deviation', 'Deviation = compass error − variation', nameEastWest(dev), dev, 'deg'),
    ],
  }
}

// ---------------------------------------------------------------------------------------------
// Whole checks: gyro error by time azimuth and by amplitude

export interface CompassReading {
  compassBearing: number
  variationDeg: number
}

export interface GyroCheckResult {
  trueBearing: number
  gyro: GyroErrorResult
  compass?: CompassErrorResult
  steps: Step[]
  warnings: string[]
}

/** Gyro error (and optionally compass error and deviation) by the time azimuth of a body. */
export function gyroErrorByTimeAzimuth(input: TimeAzimuthInput & { gyroBearing: number; compass?: CompassReading }): GyroCheckResult & { azimuth: TimeAzimuthResult } {
  const az = timeAzimuth(input)
  const gyro = gyroError({ trueBearing: az.zn, gyroBearing: input.gyroBearing })
  const compass = input.compass ? compassError({ trueBearing: az.zn, ...input.compass }) : undefined
  return {
    trueBearing: az.zn,
    gyro,
    ...(compass ? { compass } : {}),
    azimuth: az,
    steps: [...az.steps, ...gyro.steps, ...(compass?.steps ?? [])],
    warnings: [...az.warnings, ...gyro.warnings],
  }
}

/** Gyro error (and optionally compass error and deviation) by amplitude. */
export function gyroErrorByAmplitude(input: AmplitudeObservationInput & { gyroBearing: number; compass?: CompassReading }): GyroCheckResult & { amplitude: AmplitudeObservationResult } {
  const amp = amplitudeObservation(input)
  const gyro = gyroError({ trueBearing: amp.trueBearing, gyroBearing: input.gyroBearing })
  const compass = input.compass ? compassError({ trueBearing: amp.trueBearing, ...input.compass }) : undefined
  return {
    trueBearing: amp.trueBearing,
    gyro,
    ...(compass ? { compass } : {}),
    amplitude: amp,
    steps: [...amp.steps, ...gyro.steps, ...(compass?.steps ?? [])],
    warnings: [...amp.warnings, ...gyro.warnings],
  }
}
