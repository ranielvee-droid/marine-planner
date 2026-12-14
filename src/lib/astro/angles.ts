/**
 * Angle arithmetic and the arc-minute formatting used by every navigation readout.
 *
 * Conventions used throughout src/lib/astro:
 * - Angles are decimal degrees. Latitude and declination are positive north, negative south.
 *   Longitude is positive east, negative west (so LHA = GHA + longitude).
 * - GHA, SHA, LHA, RA and bearings are normalised to [0, 360).
 * - Altitude corrections and intercepts are in arc-minutes (1′ of arc = 1 nautical mile on a
 *   great circle).
 */

export const DEG2RAD = Math.PI / 180
export const RAD2DEG = 180 / Math.PI

/** Thrown for inputs the navigation functions cannot use (non-finite numbers, latitude > 90°…). */
export class AstroInputError extends RangeError {
  constructor(message: string) {
    super(message)
    this.name = 'AstroInputError'
  }
}

export function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new AstroInputError(`${name} must be a finite number`)
}

export function assertLatitude(lat: number, name = 'latitude'): void {
  assertFinite(lat, name)
  if (lat < -90 || lat > 90) throw new AstroInputError(`${name} must be between -90° and +90°`)
}

/** [0, 360). */
export function norm360(deg: number): number {
  const x = deg % 360
  const y = x < 0 ? x + 360 : x
  // -1e-15 % 360 + 360 can round to exactly 360.
  return y >= 360 ? 0 : y
}

/** (-180, 180]. */
export function norm180(deg: number): number {
  const x = norm360(deg)
  return x > 180 ? x - 360 : x
}

export const sind = (deg: number): number => Math.sin(deg * DEG2RAD)
export const cosd = (deg: number): number => Math.cos(deg * DEG2RAD)
export const tand = (deg: number): number => Math.tan(deg * DEG2RAD)
/** asin in degrees, argument clamped to [-1, 1] against rounding just outside the domain. */
export const asind = (x: number): number => Math.asin(Math.max(-1, Math.min(1, x))) * RAD2DEG
export const acosd = (x: number): number => Math.acos(Math.max(-1, Math.min(1, x))) * RAD2DEG
export const atan2d = (y: number, x: number): number => Math.atan2(y, x) * RAD2DEG

/** Degrees and minutes as numbers, e.g. 123.76 → { deg: 123, min: 45.6 }, rounded at `decimals` with the carry. */
export function splitDM(absDeg: number, decimals = 1): { deg: number; min: number } {
  const scale = 10 ** decimals
  const units = Math.round(Math.abs(absDeg) * 60 * scale)
  const perDeg = 60 * scale
  return { deg: Math.floor(units / perDeg), min: (units % perDeg) / scale }
}

function dmText(absDeg: number, decimals: number, degPad: number): { text: string; zero: boolean } {
  const { deg, min } = splitDM(absDeg, decimals)
  const minText = min.toFixed(decimals).padStart(decimals > 0 ? 3 + decimals : 2, '0')
  return { text: `${String(deg).padStart(degPad, '0')}° ${minText}′`, zero: deg === 0 && min === 0 }
}

/**
 * Degrees and decimal minutes: formatDM(123.76) → "123° 45.6′". Negative values keep a leading "-"
 * (use the N/S/E/W helpers for named values). Non-finite → "".
 */
export function formatDM(deg: number, decimals = 1): string {
  if (!Number.isFinite(deg)) return ''
  const { text, zero } = dmText(deg, decimals, 1)
  return deg < 0 && !zero ? `-${text}` : text
}

/** 'N' for ≥ 0, 'S' for < 0. */
export function nameNS(deg: number): 'N' | 'S' {
  return deg < 0 ? 'S' : 'N'
}

/** 'E' for ≥ 0, 'W' for < 0. */
export function nameEW(deg: number): 'E' | 'W' {
  return deg < 0 ? 'W' : 'E'
}

/** Latitude: "45° 12.3′ N". A value that rounds to 0° 00.0′ is named N. */
export function formatLat(deg: number, decimals = 1): string {
  if (!Number.isFinite(deg)) return ''
  const { text, zero } = dmText(deg, decimals, 2)
  return `${text} ${zero ? 'N' : nameNS(deg)}`
}

/** Longitude, wrapped into (-180, 180]: "123° 45.6′ W". */
export function formatLon(deg: number, decimals = 1): string {
  if (!Number.isFinite(deg)) return ''
  const v = norm180(deg)
  const { text, zero } = dmText(v, decimals, 3)
  return `${text} ${zero ? 'E' : nameEW(v)}`
}

/** Declination in almanac style, name first: "S 16° 43.1′". */
export function formatDec(deg: number, decimals = 1): string {
  if (!Number.isFinite(deg)) return ''
  const { text, zero } = dmText(deg, decimals, 2)
  return `${zero ? 'N' : nameNS(deg)} ${text}`
}

/** An hour angle (GHA, SHA, LHA) in [0, 360): "012° 34.5′" (three-digit degrees). */
export function formatHourAngle(deg: number, decimals = 1): string {
  if (!Number.isFinite(deg)) return ''
  const units = Math.round(norm360(deg) * 60 * 10 ** decimals)
  // 359° 59.96′ rounds to 360° 00.0′: show it as 000° 00.0′.
  const wrapped = units >= 360 * 60 * 10 ** decimals ? 0 : units
  return dmText(wrapped / (60 * 10 ** decimals), decimals, 3).text
}

/** Signed arc-minutes: "+1.2′", "-3.4′", "0.0′". */
export function formatArcmin(min: number, decimals = 1): string {
  if (!Number.isFinite(min)) return ''
  const fixed = Math.abs(min).toFixed(decimals)
  if (Number(fixed) === 0) return `${fixed}′`
  return `${min < 0 ? '-' : '+'}${fixed}′`
}

/** True bearing / azimuth with three-digit degrees: "005.3°". */
export function formatBearing(deg: number, decimals = 1): string {
  if (!Number.isFinite(deg)) return ''
  let v = Number(norm360(deg).toFixed(decimals))
  if (v >= 360) v = 0
  const [whole, frac] = v.toFixed(decimals).split('.')
  return `${(whole ?? '0').padStart(3, '0')}${frac === undefined ? '' : `.${frac}`}°`
}

/** Decimal degrees with a sign, for step values: "+0.6°", "-1.2°". */
export function formatSignedDeg(deg: number, decimals = 1): string {
  if (!Number.isFinite(deg)) return ''
  const fixed = Math.abs(deg).toFixed(decimals)
  if (Number(fixed) === 0) return `${fixed}°`
  return `${deg < 0 ? '-' : '+'}${fixed}°`
}

/** Degrees + minutes → decimal degrees (sign taken from `deg`, or from `negative`). For input forms. */
export function dmToDeg(deg: number, min: number, negative = false): number {
  assertFinite(deg, 'degrees')
  assertFinite(min, 'minutes')
  if (min < 0 || min >= 60) throw new AstroInputError('minutes must be in [0, 60)')
  const v = Math.abs(deg) + min / 60
  return negative || deg < 0 || Object.is(deg, -0) ? -v : v
}
