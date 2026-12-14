/**
 * Sextant altitude corrections: Hs → (index error) → (dip) → Ha → (refraction, semi-diameter,
 * parallax) → Ho. Every step is returned as data.
 *
 * Methods (described in docs/navigation/method.md, "Altitude corrections"):
 * - Index error: the reading of the sextant with the mirrors parallel. "On the arc" (reads high)
 *   is entered positive and subtracted; "off the arc" negative and added. Index correction IC = −IE.
 * - Dip of the sea horizon: 1.76′ × √(height of eye in metres), the standard expression used with
 *   the Nautical Almanac (geometric dip reduced for average terrestrial refraction).
 * - Refraction: Bennett's formula (G. G. Bennett, 1982; given in Meeus, Astronomical Algorithms,
 *   ch. 16): R = cot(Ha + 7.31 / (Ha + 4.4)) arc-minutes, Ha in degrees, for 10 °C and 1010 hPa,
 *   scaled for other conditions by (P / 1010) × (283 / (273 + T)). Accuracy about 0.07′ above 0°;
 *   refraction is unreliable for any method below about 5° (warning given).
 * - Semi-diameter: + SD for the lower limb, − SD for the upper limb. The Moon's SD is augmented for
 *   the observer being nearer the Moon than the Earth's centre by about R·sin(H):
 *   SD′ = SD × (1 + sin HP × sin H) (first order in the parallax; error < 0.01′).
 * - Parallax in altitude: sin p = sin HP × cos H, with H = Ha − R the refraction-corrected
 *   altitude. For small HP this is the familiar p = HP·cos H.
 * - Ho = Ha − R ± SD + p.
 * Ignored (documented limitations): the phase of Venus and Mars, the Earth's oblateness in the
 * Moon's parallax (up to about 0.2′ at high latitudes), and irradiation.
 */
import { AstroInputError, assertFinite, asind, cosd, formatArcmin, formatDM, sind, tand } from './angles'
import { step, type Step } from './steps'

export type Limb = 'lower' | 'upper' | 'centre'
export type CorrectionBody = 'sun' | 'moon' | 'planet' | 'star'

export interface AltitudeCorrectionInput {
  /** Sextant altitude, degrees. */
  hs: number
  /** Index error in arc-minutes: positive ON the arc (subtract), negative OFF the arc (add). Default 0. */
  indexErrorMin?: number
  /** Height of eye above the sea in metres (for dip). */
  heightOfEyeM: number
  body: CorrectionBody
  /** Limb observed (Sun and Moon). Default 'lower' for the Sun and Moon, 'centre' otherwise. */
  limb?: Limb
  /** Geocentric semi-diameter in arc-minutes (Sun, Moon), from the almanac. */
  sdMin?: number
  /** Equatorial horizontal parallax in arc-minutes (Sun, Moon, Venus, Mars), from the almanac. */
  hpMin?: number
  /** Air temperature in °C. Default 10. */
  temperatureC?: number
  /** Atmospheric pressure in hPa (mb). Default 1010. */
  pressureHPa?: number
}

export interface AltitudeCorrectionResult {
  /** Observed altitude, degrees. */
  ho: number
  /** Apparent altitude (after index error and dip), degrees. */
  ha: number
  /** Each correction in arc-minutes (signed as applied). */
  parts: {
    indexCorrection: number
    dip: number
    refraction: number
    semiDiameter: number
    parallax: number
    total: number
  }
  steps: Step[]
  warnings: string[]
}

/** Dip of the sea horizon in arc-minutes for a height of eye in metres: 1.76′ √h. */
export function dipMin(heightOfEyeM: number): number {
  assertFinite(heightOfEyeM, 'height of eye')
  if (heightOfEyeM < 0) throw new AstroInputError('height of eye must not be negative')
  return 1.76 * Math.sqrt(heightOfEyeM)
}

/** Temperature and pressure factor for refraction (Meeus ch. 16): (P/1010)·(283/(273+T)). */
export function refractionFactor(temperatureC = 10, pressureHPa = 1010): number {
  assertFinite(temperatureC, 'temperature')
  assertFinite(pressureHPa, 'pressure')
  if (temperatureC <= -273) throw new AstroInputError('temperature must be above absolute zero')
  if (pressureHPa <= 0) throw new AstroInputError('pressure must be positive')
  return (pressureHPa / 1010) * (283 / (273 + temperatureC))
}

/**
 * Bennett's refraction in arc-minutes for an apparent altitude in degrees (10 °C, 1010 hPa unless
 * given). Clamped at 0 near the zenith (the formula gives -0.001′ at 90°).
 */
export function refractionMin(apparentAltDeg: number, temperatureC = 10, pressureHPa = 1010): number {
  assertFinite(apparentAltDeg, 'apparent altitude')
  if (apparentAltDeg < -1 || apparentAltDeg > 90) throw new AstroInputError('apparent altitude out of range for the refraction formula (-1° to 90°)')
  const r = 1 / tand(apparentAltDeg + 7.31 / (apparentAltDeg + 4.4))
  return Math.max(0, r) * refractionFactor(temperatureC, pressureHPa)
}

/** Parallax in altitude, arc-minutes: sin p = sin HP · cos H. */
export function parallaxInAltitudeMin(hpMin: number, altitudeDeg: number): number {
  return asind(sind(hpMin / 60) * cosd(altitudeDeg)) * 60
}

/** The Moon's augmented (topocentric) semi-diameter, arc-minutes. */
export function augmentedMoonSdMin(sdMin: number, hpMin: number, altitudeDeg: number): number {
  return sdMin * (1 + sind(hpMin / 60) * sind(altitudeDeg))
}

const LOW_ALTITUDE_DEG = 5

/** Hs → Ho with every step. Throws AstroInputError for unusable input. */
export function correctAltitude(input: AltitudeCorrectionInput): AltitudeCorrectionResult {
  const { hs, body } = input
  assertFinite(hs, 'sextant altitude')
  if (hs < -1 || hs > 90) throw new AstroInputError('sextant altitude must be between -1° and 90°')
  const ie = input.indexErrorMin ?? 0
  assertFinite(ie, 'index error')
  if (Math.abs(ie) > 30) throw new AstroInputError('index error must be within ±30′')
  const temperatureC = input.temperatureC ?? 10
  const pressureHPa = input.pressureHPa ?? 1010
  const limb: Limb = input.limb ?? (body === 'sun' || body === 'moon' ? 'lower' : 'centre')
  const warnings: string[] = []
  const steps: Step[] = []

  steps.push(step('hs', 'Sextant altitude Hs', formatDM(hs), hs, 'deg'))
  const ic = -ie
  steps.push(
    step(
      'indexCorrection',
      ie === 0 ? 'Index error nil' : `Index error ${Math.abs(ie).toFixed(1)}′ ${ie > 0 ? 'on the arc (subtract)' : 'off the arc (add)'}`,
      formatArcmin(ic),
      ic,
      'arcmin',
    ),
  )
  const dip = -dipMin(input.heightOfEyeM)
  steps.push(step('dip', `Dip for height of eye ${input.heightOfEyeM.toFixed(1)} m (1.76′√h)`, formatArcmin(dip), dip, 'arcmin'))
  const ha = hs + (ic + dip) / 60
  steps.push(step('ha', 'Apparent altitude Ha = Hs + IC + dip', formatDM(ha), ha, 'deg'))
  if (ha < -1) throw new AstroInputError('apparent altitude is below -1°: the body is not observable above this horizon')
  if (ha < LOW_ALTITUDE_DEG) warnings.push('Altitude below 5°: refraction is uncertain; treat the result with caution.')

  const refr = refractionMin(ha, temperatureC, pressureHPa)
  const factor = refractionFactor(temperatureC, pressureHPa)
  steps.push(
    step(
      'refraction',
      factor === 1
        ? 'Refraction R (Bennett, 10 °C, 1010 hPa)'
        : `Refraction R (Bennett × ${factor.toFixed(3)} for ${temperatureC} °C, ${pressureHPa} hPa)`,
      formatArcmin(-refr),
      -refr,
      'arcmin',
    ),
  )
  const h = ha - refr / 60 // refraction-corrected apparent altitude

  let sd = 0
  if (limb !== 'centre') {
    if (input.sdMin === undefined) throw new AstroInputError('semi-diameter is required for a limb observation')
    assertFinite(input.sdMin, 'semi-diameter')
    let sdUsed = input.sdMin
    if (body === 'moon') {
      if (input.hpMin === undefined) throw new AstroInputError("the Moon's horizontal parallax is required")
      sdUsed = augmentedMoonSdMin(input.sdMin, input.hpMin, h)
      steps.push(step('sdAugmented', `Moon SD ${input.sdMin.toFixed(1)}′ augmented: SD × (1 + sin HP · sin H)`, `${sdUsed.toFixed(2)}′`, sdUsed, 'arcmin'))
    }
    sd = limb === 'lower' ? sdUsed : -sdUsed
    steps.push(step('semiDiameter', `Semi-diameter (${limb} limb ${limb === 'lower' ? '+' : '−'})`, formatArcmin(sd), sd, 'arcmin'))
  }

  let par = 0
  if (input.hpMin !== undefined) {
    assertFinite(input.hpMin, 'horizontal parallax')
    if (input.hpMin < 0 || input.hpMin > 62) throw new AstroInputError('horizontal parallax must be between 0′ and 62′')
    par = parallaxInAltitudeMin(input.hpMin, h)
    steps.push(step('parallax', `Parallax in altitude (HP ${input.hpMin.toFixed(1)}′ × cos H)`, formatArcmin(par), par, 'arcmin'))
  } else if (body === 'moon') {
    throw new AstroInputError("the Moon's horizontal parallax is required")
  }

  const ho = h + (sd + par) / 60
  const total = (ho - hs) * 60
  steps.push(step('totalCorrection', 'Total correction', formatArcmin(total), total, 'arcmin'))
  steps.push(step('ho', 'Observed altitude Ho', formatDM(ho), ho, 'deg'))

  return { ho, ha, parts: { indexCorrection: ic, dip, refraction: -refr, semiDiameter: sd, parallax: par, total }, steps, warnings }
}
