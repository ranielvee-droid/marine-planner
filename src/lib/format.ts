/**
 * Display formatting for readouts. Pure functions; locale-independent on purpose:
 * bearings, positions and distances are read the same way on every bridge.
 * Invalid numbers format as an empty string (bearings as `---`, instrument style),
 * so the UI decides how to show "no value".
 */

const MASK = '••••'
const DEGREE = '°'
const PRIME = '′'

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min
  return Math.min(max, Math.max(min, value))
}

/**
 * `•••• 1234`: hides everything but the last `visible` characters (whitespace ignored).
 * Values no longer than `visible` are fully masked rather than revealed.
 */
export function maskSensitive(value: string, visible = 4): string {
  const compact = value.replace(/\s+/g, '')
  if (compact.length === 0) return ''
  const keep = Math.max(0, Math.floor(visible))
  if (keep === 0 || compact.length <= keep) return MASK
  return `${MASK} ${compact.slice(-keep)}`
}

/** Three-digit bearing: 7 → `007`, 359.6 → `000`, -10 → `350`. Non-finite → `---`. */
export function padBearing(degrees: number): string {
  if (!Number.isFinite(degrees)) return '---'
  const rounded = Math.round(degrees)
  const normalized = ((rounded % 360) + 360) % 360
  return String(normalized).padStart(3, '0')
}

/** Fixed-decimal numeral without grouping; `-0` prints as `0`. Non-finite → empty string. */
export function formatNumeral(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return ''
  const fixed = Math.abs(value).toFixed(Math.max(0, Math.floor(digits)))
  const isZero = Number(fixed) === 0
  return value < 0 && !isZero ? `-${fixed}` : fixed
}

interface DegreesMinutes {
  degrees: number
  minutes: string
}

/** Splits an absolute decimal angle into whole degrees and padded decimal minutes, carrying 60.000′ into the degrees. */
function toDegreesMinutes(absolute: number, decimals: number): DegreesMinutes {
  let degrees = Math.floor(absolute)
  let minutes = Number(((absolute - degrees) * 60).toFixed(decimals))
  if (minutes >= 60) {
    degrees += 1
    minutes = 0
  }
  const [whole, fraction] = minutes.toFixed(decimals).split('.')
  const minuteText = fraction === undefined ? (whole ?? '0').padStart(2, '0') : `${(whole ?? '0').padStart(2, '0')}.${fraction}`
  return { degrees, minutes: minuteText }
}

/** `14°35.123′N`; negative is South; ±90 clamps. Non-finite → empty string. */
export function formatLatitude(decimalDegrees: number, decimals = 3): string {
  if (!Number.isFinite(decimalDegrees)) return ''
  const value = clamp(decimalDegrees, -90, 90)
  const hemisphere = value < 0 ? 'S' : 'N'
  const { degrees, minutes } = toDegreesMinutes(Math.abs(value), decimals)
  return `${String(degrees).padStart(2, '0')}${DEGREE}${minutes}${PRIME}${hemisphere}`
}

/** `120°58.456′E`; negative is West; wraps into (-180, 180]. Non-finite → empty string. */
export function formatLongitude(decimalDegrees: number, decimals = 3): string {
  if (!Number.isFinite(decimalDegrees)) return ''
  let value = ((((decimalDegrees + 180) % 360) + 360) % 360) - 180
  if (value === -180) value = 180
  const hemisphere = value < 0 ? 'W' : 'E'
  const { degrees, minutes } = toDegreesMinutes(Math.abs(value), decimals)
  return `${String(degrees).padStart(3, '0')}${DEGREE}${minutes}${PRIME}${hemisphere}`
}

/** `14°35.123′N 120°58.456′E`. */
export function formatPosition(latitude: number, longitude: number, decimals = 3): string {
  const lat = formatLatitude(latitude, decimals)
  const lon = formatLongitude(longitude, decimals)
  return lat && lon ? `${lat} ${lon}` : ''
}

/** `12.3 nm`. Non-finite → empty string. */
export function formatDistanceNm(nauticalMiles: number, digits = 1): string {
  const numeral = formatNumeral(nauticalMiles, digits)
  return numeral === '' ? '' : `${numeral} nm`
}
