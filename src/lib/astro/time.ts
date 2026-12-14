/**
 * Time scales and the navigator's time conversions (UTC, zone time, LMT, chronometer error).
 *
 * Time scales (see docs/navigation/method.md, "Time"):
 * - Input instants are UTC (a JS Date, or civil fields converted here).
 * - Hour angles need UT1 (the Earth's rotation angle). UT1 = UTC + DUT1, where |DUT1| < 0.9 s is
 *   broadcast with time signals. Default DUT1 = 0, i.e. UT1 is taken as UTC, as in everyday
 *   navigation. The worst case (0.9 s) moves every GHA by 0.9 × 15″ = 0.23′; today's DUT1 is much
 *   smaller. Enter DUT1 for a closer comparison with the almanac.
 * - The ephemerides run on Terrestrial Time (TT). TT is an atomic scale: TT = TAI + 32.184 s and
 *   TAI = UTC + (leap seconds). So TT − UTC is known exactly from the leap-second count
 *   (69.184 s since 2017-01-01), with no prediction needed. ΔT = TT − UT1 = (TT − UTC) − DUT1.
 * - Before 1999 the leap-second table here is not used; ΔT falls back to the Espenak & Meeus
 *   polynomial from astronomy-engine (good to about a second for recent decades). Navigation use
 *   is for the present day; the fallback only keeps old dates working.
 */
import { DeltaT_EspenakMeeus } from 'astronomy-engine'

import { AstroInputError, assertFinite, norm180 } from './angles'
import { step, type Step } from './steps'

export const MS_PER_DAY = 86_400_000
/** Julian Date of 1970-01-01T00:00:00Z (the JS epoch). */
export const JD_UNIX_EPOCH = 2_440_587.5
export const JD_J2000 = 2_451_545.0
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0)

/** TAI − UTC (s) from the IERS leap-second announcements, start of each step (UTC). */
const LEAP_SECONDS: readonly (readonly [number, number])[] = [
  [Date.UTC(2017, 0, 1), 37],
  [Date.UTC(2015, 6, 1), 36],
  [Date.UTC(2012, 6, 1), 35],
  [Date.UTC(2009, 0, 1), 34],
  [Date.UTC(2006, 0, 1), 33],
  [Date.UTC(1999, 0, 1), 32],
]

/** TT − TAI, fixed by definition. */
export const TT_MINUS_TAI = 32.184

function assertDate(d: Date, name = 'time'): void {
  if (!(d instanceof Date) || !Number.isFinite(d.getTime())) throw new AstroInputError(`${name} must be a valid date`)
}

/** TAI − UTC in seconds, or undefined before 1999 (outside the table). */
export function taiMinusUtc(utc: Date): number | undefined {
  const t = utc.getTime()
  for (const [start, value] of LEAP_SECONDS) if (t >= start) return value
  return undefined
}

export interface TimeScales {
  /** The UTC instant given. */
  utc: Date
  /** DUT1 = UT1 − UTC in seconds (0 unless given). */
  dut1: number
  /** Julian Date on the UT1 scale. */
  jdUt1: number
  /** Julian Date on the TT scale. */
  jdTt: number
  /** ΔT = TT − UT1 in seconds. */
  deltaT: number
  /** How ΔT was obtained. */
  deltaTSource: 'leap-seconds' | 'polynomial'
}

/** The time scales for a UTC instant. `dut1Seconds` = UT1 − UTC (|DUT1| < 0.9 s). */
export function timeScales(utc: Date, dut1Seconds = 0): TimeScales {
  assertDate(utc, 'UTC')
  assertFinite(dut1Seconds, 'DUT1')
  if (Math.abs(dut1Seconds) > 1) throw new AstroInputError('DUT1 must be within ±1 s')
  const ms = utc.getTime()
  const jdUtc = ms / MS_PER_DAY + JD_UNIX_EPOCH
  const jdUt1 = jdUtc + dut1Seconds / 86_400
  const leap = taiMinusUtc(utc)
  if (leap !== undefined) {
    const ttMinusUtc = TT_MINUS_TAI + leap
    return { utc, dut1: dut1Seconds, jdUt1, jdTt: jdUtc + ttMinusUtc / 86_400, deltaT: ttMinusUtc - dut1Seconds, deltaTSource: 'leap-seconds' }
  }
  const deltaT = DeltaT_EspenakMeeus((ms - J2000_MS) / MS_PER_DAY)
  return { utc, dut1: dut1Seconds, jdUt1, jdTt: jdUt1 + deltaT / 86_400, deltaT, deltaTSource: 'polynomial' }
}

/** Julian Date of a UTC instant (UTC scale). */
export function julianDate(utc: Date): number {
  assertDate(utc, 'UTC')
  return utc.getTime() / MS_PER_DAY + JD_UNIX_EPOCH
}

// ---------------------------------------------------------------------------------------------
// Civil times: zone time, LMT, chronometer.

/** A wall-clock reading without a zone: what the navigator writes in the deck log. */
export interface CivilDateTime {
  year: number
  /** 1–12 */
  month: number
  day: number
  hour: number
  minute: number
  /** May carry a fraction. */
  second: number
}

function civilToMs(c: CivilDateTime): number {
  for (const [k, v] of Object.entries(c)) assertFinite(v as number, k)
  const ms = Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute, 0) + c.second * 1000
  if (!Number.isFinite(ms)) throw new AstroInputError('invalid date and time')
  return ms
}

/** Civil fields of a millisecond count read on the UTC clock (callers shift it first for other clocks). */
function msToCivil(ms: number): CivilDateTime {
  const d = new Date(ms)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds() + d.getUTCMilliseconds() / 1000,
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
/** No-break space: a displayed date and time never breaks inside (DESIGN.md, one human date format). */
const NBSP = '\u00A0'

const p2 = (n: number) => String(n).padStart(2, '0')
/** Seconds as "05", or "05.3" when fractional (rounded to 0.1 s). */
const secText = (s: number) => (Number.isInteger(s) ? p2(s) : s.toFixed(1).padStart(4, '0'))

/**
 * "20 Mar 2026 06:04:05" for what the officer reads (step values, captions): the app's one human date
 * format (`02 Jan 2027`, as `formatYmdDisplay` writes it) and the 24-hour clock, joined with no-break
 * spaces so the whole time stays one figure. ISO is for files and storage only: see `formatCivilIso`.
 */
export function formatCivil(c: CivilDateTime): string {
  return `${p2(c.day)}${NBSP}${MONTHS[c.month - 1] ?? '?'}${NBSP}${c.year}${NBSP}${p2(c.hour)}:${p2(c.minute)}:${secText(c.second)}`
}

/** "2026-03-20 06:04:05": the ISO date and the clock, for files (CSV) and storage only. */
export function formatCivilIso(c: CivilDateTime): string {
  return `${c.year}-${p2(c.month)}-${p2(c.day)} ${p2(c.hour)}:${p2(c.minute)}:${secText(c.second)}`
}

/** "21 Jun 2026 08:30:00 UTC" (no-break spaces), for display. */
export function formatUtc(utc: Date): string {
  return `${formatCivil(msToCivil(utc.getTime()))}${NBSP}UTC`
}

/** "2026-06-21 08:30:00 UTC", for files (the CSV export) and storage only. */
export function formatUtcIso(utc: Date): string {
  return `${formatCivilIso(msToCivil(utc.getTime()))} UTC`
}

/**
 * Zone description (ZD), the navigator's convention: the hours to ADD to zone time to get UTC.
 * West longitudes have positive ZD (+5 at 75° W), east negative (-8 at 120° E).
 * Fractional zones (e.g. -5.5) are allowed.
 */
export function zoneDescriptionFromLongitude(lonDeg: number): number {
  assertFinite(lonDeg, 'longitude')
  const lon = norm180(lonDeg)
  // Each zone is 15° wide, centred on a multiple of 15°. ±180 (the zone split by the date line) → ±12.
  const zd = -Math.round(lon / 15)
  return zd === 0 ? 0 : zd
}

/** "+05", "-08", "-05:30", "0" for the zone description. */
export function formatZoneDescription(zd: number): string {
  assertFinite(zd, 'zone description')
  if (zd === 0) return '0'
  const sign = zd > 0 ? '+' : '-'
  const totalMin = Math.round(Math.abs(zd) * 60)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return `${sign}${String(h).padStart(2, '0')}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

/** Parses "+05", "-8", "-05:30", "0", "+5.5" into hours (ZD convention above). */
export function parseZoneDescription(text: string): number {
  const m = /^\s*([+-]?)(\d{1,2})(?::([0-5]\d)|\.(\d+))?\s*$/.exec(text)
  if (!m) throw new AstroInputError('zone description must look like +05, -08 or -05:30')
  const hours = Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0) + (m[4] ? Number(`0.${m[4]}`) : 0)
  if (hours > 14) throw new AstroInputError('zone description must be within ±14 h')
  return m[1] === '-' ? -hours : hours
}

export interface TimeConversion {
  utc: Date
  steps: Step[]
}

/** Zone time + ZD → UTC (UTC = ZT + ZD). */
export function zoneTimeToUtc(zoneTime: CivilDateTime, zd: number): TimeConversion {
  assertFinite(zd, 'zone description')
  if (Math.abs(zd) > 14) throw new AstroInputError('zone description must be within ±14 h')
  const utcMs = civilToMs(zoneTime) + zd * 3_600_000
  const utc = new Date(utcMs)
  return {
    utc,
    steps: [
      step('zt', 'Zone time', formatCivil(zoneTime)),
      step('zd', 'Zone description (UTC = ZT + ZD)', formatZoneDescription(zd), zd, 'hours'),
      step('utc', 'UTC', formatUtc(utc)),
    ],
  }
}

/** UTC → zone time for a ZD (ZT = UTC − ZD). */
export function utcToZoneTime(utc: Date, zd: number): CivilDateTime {
  assertDate(utc, 'UTC')
  assertFinite(zd, 'zone description')
  return msToCivil(utc.getTime() - zd * 3_600_000)
}

/**
 * Local Mean Time → UTC. LMT differs from UT by the longitude in time (15° = 1 h), east ahead:
 * UT = LMT − λ/15 with λ east-positive.
 */
export function lmtToUtc(lmt: CivilDateTime, lonDeg: number): TimeConversion {
  assertFinite(lonDeg, 'longitude')
  const lon = norm180(lonDeg)
  const lonHours = lon / 15
  const utc = new Date(civilToMs(lmt) - lonHours * 3_600_000)
  return {
    utc,
    steps: [
      step('lmt', 'LMT', formatCivil(lmt)),
      step('longitudeTime', 'Longitude in time (λ/15, east +)', `${lonHours >= 0 ? '+' : '-'}${formatHms(Math.abs(lonHours) * 3600)}`, lonHours, 'hours'),
      step('utc', 'UTC = LMT − longitude in time', formatUtc(utc)),
    ],
  }
}

/** UTC → LMT for a longitude (east +). */
export function utcToLmt(utc: Date, lonDeg: number): CivilDateTime {
  assertDate(utc, 'UTC')
  assertFinite(lonDeg, 'longitude')
  return msToCivil(utc.getTime() + (norm180(lonDeg) / 15) * 3_600_000)
}

/** "1h 02m 03s" style, for longitude in time and similar. */
export function formatHms(totalSeconds: number): string {
  const s = Math.round(Math.abs(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`
}

/**
 * Chronometer reading → UTC. `errorSeconds` is the chronometer error with the navigator's naming:
 * positive = FAST (subtract it), negative = SLOW (add it).
 */
export function chronometerToUtc(reading: Date, errorSeconds: number): TimeConversion {
  assertDate(reading, 'chronometer reading')
  assertFinite(errorSeconds, 'chronometer error')
  const utc = new Date(reading.getTime() - errorSeconds * 1000)
  const named = errorSeconds === 0 ? 'nil' : `${Math.abs(errorSeconds).toFixed(1)} s ${errorSeconds > 0 ? 'fast (subtract)' : 'slow (add)'}`
  return {
    utc,
    steps: [
      step('chronometer', 'Chronometer reading', formatCivil(msToCivil(reading.getTime()))),
      step('chronometerError', 'Chronometer error', named, errorSeconds, 'seconds'),
      step('utc', 'UTC', formatUtc(utc)),
    ],
  }
}
