/**
 * Liberal readers for what the officer types into the navigation tools (craft rules F18, Postel's law):
 * be generous in what is accepted, strict and consistent in what is shown. Pure functions, no core
 * import (the hub and the log can use them without loading the ephemeris).
 *
 * Every reader returns `{ ok: true, value }` or `{ ok: false, error }`, where `error` is a stable code
 * the screens turn into a sentence that names the problem and the fix.
 */

export type ParseError = 'empty' | 'format' | 'minutes' | 'seconds' | 'range'
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: ParseError }

const ok = <T,>(value: T): Parsed<T> => ({ ok: true, value })
const fail = <T,>(error: ParseError): Parsed<T> => ({ ok: false, error })

/** Unicode minus, en dash and the like become "-"; decimal commas become points. */
function tidy(text: string): string {
  return text
    .replace(/[º˚]/g, '°')
    .normalize('NFKC')
    .replace(/[\u2212\u2012\u2013\u2014]/g, '-')
    .replace(/(\d),(\d)/g, '$1.$2')
    .trim()
}

export type AngleKind = 'lat' | 'lon' | 'alt'

export interface AngleValue {
  /** Absolute value in decimal degrees. */
  deg: number
  /** Present when the text named it (a letter, or a minus sign for south / west). */
  hemisphere?: 'N' | 'S' | 'E' | 'W'
}

const LIMIT: Record<AngleKind, number> = { lat: 90, lon: 180, alt: 90 }

/**
 * Degrees and minutes as typed: `35 12.4`, `35°12.4'`, `35° 12.4′ N`, `N 35 12.4`, `35-12.4`, `35:12.4`,
 * `35d12.4m`, `35 12 24` (degrees, minutes, seconds), `35.2067` (decimal degrees), `-35 12.4` (south or
 * west). A hemisphere letter (N/S for latitude, E/W for longitude) may lead or trail; it is returned so
 * the N/S or E/W toggle can follow it. Minutes and seconds must be under 60; degrees must be whole when
 * minutes follow; latitude and altitude are at most 90°, longitude 180°.
 */
export function parseAngle(raw: string, kind: AngleKind): Parsed<AngleValue> {
  let text = tidy(raw).toUpperCase()
  if (text === '') return fail('empty')
  let hemisphere: AngleValue['hemisphere']
  const letters = kind === 'lat' ? 'NS' : kind === 'lon' ? 'EW' : ''
  if (letters) {
    const lead = new RegExp(`^([${letters}])\\s*`).exec(text)
    const trail = new RegExp(`\\s*([${letters}])$`).exec(text)
    if (lead && trail) return fail('format')
    const found = lead ?? trail
    if (found) {
      hemisphere = found[1] as AngleValue['hemisphere']
      text = lead ? text.slice(found[0].length) : text.slice(0, found.index)
    }
  }
  // A decimal keypad has no space: `35.12.4` is degrees, minutes and tenths (two points cannot be decimal degrees).
  text = text.replace(/^([+-]?\s*\d{1,3})\.(\d{1,2}\.\d+)$/, '$1 $2')
  let negative = false
  if (text.startsWith('-') || text.startsWith('+')) {
    negative = text.startsWith('-')
    text = text.slice(1).trim()
  }
  if (negative && kind !== 'alt' && hemisphere) return fail('format')
  // Separators between the parts: spaces, degree and minute marks, dashes, colons, d / m / s letters.
  const parts = text
    .replace(/[°º˚'′’"″]/g, ' ')
    .replace(/(\d)\s*[DMS](?=\d|\s|$)/g, '$1 ')
    .split(/[\s:-]+/)
    .filter(Boolean)
  if (parts.length === 0 || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return fail('format')
  const [d, m, s] = parts.map(Number) as [number, number | undefined, number | undefined]
  if (m !== undefined && !Number.isInteger(d)) return fail('format')
  if (s !== undefined && !Number.isInteger(m)) return fail('format')
  if (m !== undefined && m >= 60) return fail('minutes')
  if (s !== undefined && s >= 60) return fail('seconds')
  const deg = d + (m ?? 0) / 60 + (s ?? 0) / 3600
  if (deg > LIMIT[kind]) return fail('range')
  if (kind === 'alt') {
    if (negative && deg > 1) return fail('range')
    return ok({ deg: negative ? -deg : deg })
  }
  if (negative) hemisphere = kind === 'lat' ? 'S' : 'W'
  return ok(hemisphere ? { deg, hemisphere } : { deg })
}

/** A signed latitude or longitude from the typed value and the toggle (north and east positive). */
export function signedCoordinate(value: AngleValue, toggle: 'N' | 'S' | 'E' | 'W'): number {
  const hemisphere = value.hemisphere ?? toggle
  return hemisphere === 'S' || hemisphere === 'W' ? -value.deg : value.deg
}

/**
 * A time of day with seconds: `08:30:15`, `083015`, `08 30 15`, `8.30.15`, `08h30m15s`, `08:30` and
 * `0830` (seconds 0), `08:30:15.5`. 24-hour clock only (navigation times are never am / pm).
 * Returns seconds from midnight.
 */
export function parseClock(raw: string): Parsed<number> {
  const text = tidy(raw).toLowerCase().replace(/\s*(utc|ut|gmt|z|hrs?)$/, '').trim()
  if (text === '') return fail('empty')
  let h: number
  let m: number
  let s = 0
  let match = /^(\d{1,2})\s*[:.h\s]\s*(\d{1,2})(?:\s*[:.m\s]\s*(\d{1,2}(?:\.\d+)?))?\s*s?$/.exec(text)
  if (match) {
    h = Number(match[1])
    m = Number(match[2])
    if (match[3] !== undefined) s = Number(match[3])
  } else if ((match = /^(\d{2})(\d{2})(\d{2}(?:\.\d+)?)?$/.exec(text))) {
    h = Number(match[1])
    m = Number(match[2])
    if (match[3] !== undefined) s = Number(match[3])
  } else return fail('format')
  if (h > 23) return fail('range')
  if (m > 59) return fail('minutes')
  if (s >= 60) return fail('seconds')
  return ok(h * 3600 + m * 60 + s)
}

/** `08:30:15` (or `08:30:15.5` with a fraction) for a number of seconds from midnight. */
export function formatClock(seconds: number): string {
  const whole = Math.floor(seconds)
  const frac = seconds - whole
  const p2 = (n: number) => String(n).padStart(2, '0')
  const base = `${p2(Math.floor(whole / 3600))}:${p2(Math.floor((whole % 3600) / 60))}:${p2(whole % 60)}`
  return frac > 0.0001 ? `${base}${frac.toFixed(1).slice(1)}` : base
}

/** A plain decimal number: `15`, `15.5`, `15,5`, `+3`, `-0.4`, with an optional unit after it. */
export function parseNumber(raw: string, opts: { min?: number; max?: number; unit?: RegExp } = {}): Parsed<number> {
  let text = tidy(raw)
  if (text === '') return fail('empty')
  if (opts.unit) text = text.replace(opts.unit, '').trim()
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return fail('format')
  const n = Number(text)
  if ((opts.min !== undefined && n < opts.min) || (opts.max !== undefined && n > opts.max)) return fail('range')
  return ok(n)
}

/**
 * Index error in arc-minutes, positive on the arc: `1.2`, `+1.2`, `-0.8`, `1.2 on`, `0.8 off`,
 * `1.2' on the arc`, `0.8 off arc`. At most 30′ either way.
 */
export function parseIndexError(raw: string): Parsed<number> {
  const text = tidy(raw).toLowerCase().replace(/['′]/g, ' ').replace(/\s+/g, ' ').trim()
  if (text === '') return fail('empty')
  const named = /^(.*?)\s*(on|off)(?: the)?(?: arc)?$/.exec(text)
  if (named) {
    const n = parseNumber(named[1] ?? '', { min: 0, max: 30 })
    if (!n.ok) return n
    return ok(named[2] === 'off' ? -n.value : n.value)
  }
  return parseNumber(text, { min: -30, max: 30 })
}

/** A true, gyro or compass bearing in degrees: `080.6`, `80.6°`, `80,6`, `360` (read as 000). */
export function parseBearing(raw: string): Parsed<number> {
  const n = parseNumber(raw, { min: 0, max: 360, unit: /\s*(°|º|deg|t|g|c)$/i })
  if (!n.ok) return n
  return ok(n.value === 360 ? 0 : n.value)
}

/** Magnetic variation, east positive: `4.5 W`, `W4.5`, `4.5°E`, `-4.5`. At most 180°. */
export function parseVariation(raw: string): Parsed<number> {
  let text = tidy(raw).toUpperCase().replace(/[°º]/g, '').trim()
  if (text === '') return fail('empty')
  let sign = 1
  const lead = /^([EW])\s*/.exec(text)
  const trail = /\s*([EW])$/.exec(text)
  if (lead && trail) return fail('format')
  const found = lead ?? trail
  if (found) {
    sign = found[1] === 'W' ? -1 : 1
    text = lead ? text.slice(found[0].length) : text.slice(0, found.index)
    if (/^[+-]/.test(text)) return fail('format')
  }
  const n = parseNumber(text, { min: -180, max: 180 })
  if (!n.ok) return n
  return ok(sign * n.value)
}

/**
 * Zone description, the hours to ADD to zone time for UTC (west of Greenwich positive): `+5`, `-8`,
 * `−05:30`, `+5.5`, `0`. A bare number without a sign is read as written. At most 14 hours.
 */
export function parseZoneDescription(raw: string): Parsed<number> {
  const text = tidy(raw).replace(/\s+/g, '')
  if (text === '') return fail('empty')
  const m = /^([+-]?)(\d{1,2})(?::([0-5]\d)|\.(\d+))?h?$/i.exec(text)
  if (!m) return fail('format')
  const hours = Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0) + (m[4] ? Number(`0.${m[4]}`) : 0)
  if (hours > 14) return fail('range')
  return ok(m[1] === '-' ? -hours : hours)
}

/** `+05`, `-08`, `-05:30`, `0`: how a zone description is shown (the core's convention). */
export function formatZoneDescription(zd: number): string {
  if (zd === 0) return '0'
  const total = Math.round(Math.abs(zd) * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${zd > 0 ? '+' : '-'}${String(h).padStart(2, '0')}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

/** Chronometer error in seconds, fast positive: `3`, `+3.5`, `-2`, `3 fast`, `2 slow`, `3 s fast`. */
export function parseChronometerError(raw: string): Parsed<number> {
  const text = tidy(raw).toLowerCase().replace(/\s+/g, ' ').trim()
  if (text === '') return fail('empty')
  const named = /^(.*?)\s*(?:s|sec|seconds?)?\s*(fast|slow)$/.exec(text)
  if (named) {
    const n = parseNumber(named[1] ?? '', { min: 0, max: 3600 })
    if (!n.ok) return n
    return ok(named[2] === 'slow' ? -n.value : n.value)
  }
  return parseNumber(text, { min: -3600, max: 3600, unit: /\s*(s|sec|seconds?)$/ })
}
