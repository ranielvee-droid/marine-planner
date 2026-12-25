/**
 * Rising, setting, twilight, meridian passage and the Moon's phase for a fixed position.
 *
 * Definitions, as in the Nautical Almanac and USNO:
 * - Sunrise / sunset: the Sun's centre at zenith distance 90° 50′ (refraction 34′, semi-diameter 16′), sea level.
 * - Civil and nautical twilight: the centre 6° and 12° below the horizon.
 * - Moonrise / moonset: zenith distance 90° 34′ + semi-diameter − horizontal parallax (upper limb).
 * - With a height of eye the dip is added, which makes rising earlier and setting later.
 * Altitudes here are geocentric. The search samples the altitude every 10 minutes, looks for a peak or trough between
 * samples that touches the limit, and closes in on each crossing, so short high-latitude days are found too.
 */
import { asind, assertFinite, assertLatitude, atan2d, cosd, norm180, norm360, sind } from './angles'
import { bodyPosition, meridianPassage, NAVIGATIONAL_STARS, PLANETS, starId, type AlmanacOptions, type BodyId } from './almanac'
import { dipMin, refractionMin } from './corrections'
import { computeHcZn, type LatLon } from './sightReduction'

const MINUTE = 60_000
const STEP_MS = 10 * MINUTE
const HORIZON_REFRACTION = 34
const SUN_LIMIT = -50 / 60
export const CIVIL_LIMIT = -6
export const NAUTICAL_LIMIT = -12

/** Geocentric altitude of a body's centre, degrees. */
export function altitudeOf(body: BodyId, utc: Date, at: LatLon, opts?: AlmanacOptions): number {
  const p = bodyPosition(body, utc, opts)
  return asind(sind(at.lat) * sind(p.dec) + cosd(at.lat) * cosd(p.dec) * cosd(p.gha + at.lon))
}

export interface Crossing {
  utc: Date
  rising: boolean
}

/** Every time in [from, from + hours) at which `height(t)` passes zero. */
export function crossings(height: (ms: number) => number, fromMs: number, hours = 24): Crossing[] {
  const end = fromMs + hours * 3_600_000
  const n = Math.ceil((end - fromMs) / STEP_MS)
  const times = Array.from({ length: n + 1 }, (_, i) => Math.min(end, fromMs + i * STEP_MS))
  const values = times.map(height)
  // A day or night shorter than a step hides between two samples: add the extreme itself.
  const points: [number, number][] = []
  times.forEach((t, i) => {
    const [a, b, c] = [values[i - 1], values[i]!, values[i + 1]]
    points.push([t, b])
    if (a === undefined || c === undefined || Math.abs(b) > 1) return
    if ((b > 0 && b <= a && b <= c) || (b <= 0 && b >= a && b >= c)) {
      const sign = b > 0 ? 1 : -1
      let [lo, hi] = [times[i - 1]!, times[i + 1]!]
      for (let k = 0; k < 40; k++) {
        const [m1, m2] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3]
        if (height(m1) * sign < height(m2) * sign) hi = m2
        else lo = m1
      }
      const m = (lo + hi) / 2
      points.push([m, height(m)])
    }
  })
  points.sort((p, q) => p[0] - q[0])
  const out: Crossing[] = []
  for (let i = 1; i < points.length; i++) {
    const [[t0, v0], [t1, v1]] = [points[i - 1]!, points[i]!]
    if (v0 > 0 === v1 > 0) continue
    let [lo, hi] = [t0, t1]
    while (hi - lo > 500) {
      const mid = (lo + hi) / 2
      if (height(mid) > 0 === v0 > 0) lo = mid
      else hi = mid
    }
    const t = Math.round((lo + hi) / 2)
    if (t < end) out.push({ utc: new Date(t), rising: v1 > 0 })
  }
  return out
}

export type SunEventId = 'nauticalDawn' | 'civilDawn' | 'sunrise' | 'noon' | 'sunset' | 'civilDusk' | 'nauticalDusk'
export type DayState = 'rises' | 'alwaysAbove' | 'alwaysBelow'

export interface SunMoonDay {
  /** In time order; high latitudes can lack some, or have one twice. */
  sun: { id: SunEventId; utc: Date }[]
  sunState: DayState
  /** Above the horizon for this many minutes of the 24 h. */
  daylightMinutes: number
  noonAltitude: number
  moon: { id: 'moonrise' | 'moonset' | 'moonTransit'; utc: Date }[]
  moonState: DayState
  /** Altitude curves, one value every 10 minutes from the start (centres, geocentric). */
  curve: { minutes: number; sun: number; moon: number }[]
  phase: MoonPhase
  dipMin: number
}

/** The 24 h from `from` at a fixed position. `heightOfEyeM` adds the dip; without it: sea level, as the almanac prints. */
export function sunMoonDay(from: Date, at: LatLon, opts: AlmanacOptions & { heightOfEyeM?: number } = {}): SunMoonDay {
  assertLatitude(at.lat)
  assertFinite(at.lon, 'longitude')
  const start = from.getTime()
  const end = start + 86_400_000
  const dip = opts.heightOfEyeM ? dipMin(opts.heightOfEyeM) : 0
  const cache = new Map<number, number>()
  const sunAlt = (ms: number): number => {
    const hit = cache.get(ms)
    if (hit !== undefined) return hit
    const v = altitudeOf('sun', new Date(ms), at, opts)
    cache.set(ms, v)
    return v
  }
  const moonHeight = (ms: number): number => {
    const p = bodyPosition('moon', new Date(ms), opts)
    const alt = asind(sind(at.lat) * sind(p.dec) + cosd(at.lat) * cosd(p.dec) * cosd(p.gha + at.lon))
    return alt - ((p.hpMin ?? 0) - HORIZON_REFRACTION - (p.sdMin ?? 0) - dip) / 60
  }
  const limit = SUN_LIMIT - dip / 60
  const upDown = crossings((ms) => sunAlt(ms) - limit, start)
  const pick = (list: Crossing[], up: SunEventId, down: SunEventId) => list.map((c) => ({ id: c.rising ? up : down, utc: c.utc }))
  const noon = meridianPassage('sun', from, at.lon, opts)
  const sun = [
    ...pick(upDown, 'sunrise', 'sunset'),
    ...pick(crossings((ms) => sunAlt(ms) - CIVIL_LIMIT, start), 'civilDawn', 'civilDusk'),
    ...pick(crossings((ms) => sunAlt(ms) - NAUTICAL_LIMIT, start), 'nauticalDawn', 'nauticalDusk'),
    ...(noon.utc.getTime() < end ? [{ id: 'noon' as const, utc: noon.utc }] : []),
  ].sort((a, b) => a.utc.getTime() - b.utc.getTime())
  const moonUpDown = crossings(moonHeight, start)
  const transit = meridianPassage('moon', from, at.lon, opts)
  const moon = [
    ...moonUpDown.map((c) => ({ id: c.rising ? ('moonrise' as const) : ('moonset' as const), utc: c.utc })),
    ...(transit.utc.getTime() < end ? [{ id: 'moonTransit' as const, utc: transit.utc }] : []),
  ].sort((a, b) => a.utc.getTime() - b.utc.getTime())
  let daylight = 0
  let up = sunAlt(start) > limit
  let last = start
  for (const c of upDown) {
    if (up) daylight += c.utc.getTime() - last
    last = c.utc.getTime()
    up = c.rising
  }
  if (up) daylight += end - last
  const state = (list: Crossing[], above: boolean): DayState => (list.length ? 'rises' : above ? 'alwaysAbove' : 'alwaysBelow')
  return {
    sun,
    sunState: state(upDown, sunAlt(start) > limit),
    daylightMinutes: daylight / MINUTE,
    noonAltitude: 90 - Math.abs(at.lat - noon.position.dec),
    moon,
    moonState: state(moonUpDown, moonHeight(start) > 0),
    curve: Array.from({ length: 145 }, (_, i) => {
      const ms = start + i * STEP_MS
      return { minutes: i * 10, sun: sunAlt(ms), moon: altitudeOf('moon', new Date(ms), at, opts) }
    }),
    phase: moonPhase(new Date(start + 43_200_000), opts),
    dipMin: dip,
  }
}

export type MoonPhaseName = 'new' | 'waxingCrescent' | 'firstQuarter' | 'waxingGibbous' | 'full' | 'waningGibbous' | 'lastQuarter' | 'waningCrescent'

export interface MoonPhase {
  /** Moon's ecliptic longitude minus the Sun's, 0 (new) to 360. */
  elongation: number
  /** Lit part of the disc, 0 to 1. */
  illuminated: number
  name: MoonPhaseName
  /** Days since the last new Moon. */
  ageDays: number
  next: { id: 'new' | 'firstQuarter' | 'full' | 'lastQuarter'; utc: Date }
}

const eclipticLongitude = (ra: number, dec: number, eps: number): number => norm360(atan2d(sind(ra) * cosd(eps) + (sind(dec) / cosd(dec)) * sind(eps), cosd(ra)))

function moonElongation(ms: number, opts?: AlmanacOptions): number {
  const utc = new Date(ms)
  const [s, m] = [bodyPosition('sun', utc, opts), bodyPosition('moon', utc, opts)]
  // Mean obliquity; nutation (under 0.003°) moves both bodies alike.
  const eps = 23.43929 - 0.0130042 * ((ms - Date.UTC(2000, 0, 1, 12)) / 86_400_000 / 36_525)
  return norm360(eclipticLongitude(m.ra, m.dec, eps) - eclipticLongitude(s.ra, s.dec, eps))
}

/** When the elongation passes `target`, near `guess`. */
function phaseTime(target: number, guess: number, opts?: AlmanacOptions): number {
  let t = guess
  for (let i = 0; i < 8; i++) {
    const off = norm180(target - moonElongation(t, opts))
    t += (off / 12.19) * 86_400_000
    if (Math.abs(off) < 0.0002) break
  }
  return t
}

export function moonPhase(utc: Date, opts?: AlmanacOptions): MoonPhase {
  const ms = utc.getTime()
  const e = moonElongation(ms, opts)
  const [s, m] = [bodyPosition('sun', utc, opts), bodyPosition('moon', utc, opts)]
  const sep = Math.acos(Math.max(-1, Math.min(1, sind(s.dec) * sind(m.dec) + cosd(s.dec) * cosd(m.dec) * cosd(s.ra - m.ra))))
  const [r, d] = [s.distanceAu ?? 1, m.distanceAu ?? 0.00257]
  const phaseAngle = Math.atan2(r * Math.sin(sep), d - r * Math.cos(sep))
  const quarters = ['new', 'firstQuarter', 'full', 'lastQuarter'] as const
  const between = ['waxingCrescent', 'waxingGibbous', 'waningGibbous', 'waningCrescent'] as const
  const q = Math.floor(e / 90) % 4
  const nextQ = (q + 1) % 4
  const next = phaseTime(nextQ * 90, ms + ((norm360(nextQ * 90 - e) || 360) / 12.19) * 86_400_000, opts)
  const lastNew = phaseTime(0, ms - (e / 12.19) * 86_400_000, opts)
  // A quarter keeps its name for about half a day on either side.
  const near = [0, 90, 180, 270].findIndex((a) => Math.abs(norm180(e - a)) < 6.1)
  return {
    elongation: e,
    illuminated: (1 + Math.cos(phaseAngle)) / 2,
    name: near >= 0 ? quarters[near]! : between[q]!,
    ageDays: Math.max(0, (ms - lastNew) / 86_400_000),
    next: { id: quarters[nextQ]!, utc: new Date(Math.round(next)) },
  }
}

// ---------------------------------------------------------------------------------------------
// Star finder

export interface SkyBody {
  body: BodyId
  name: string
  mag?: number
  starNo?: number
  /** Altitude as the sextant would show it at sea level (refraction and parallax in), degrees. */
  altitude: number
  azimuth: number
}

/** The bodies above the horizon at an instant, highest first. */
export function skyAt(utc: Date, at: LatLon, opts?: AlmanacOptions): SkyBody[] {
  assertLatitude(at.lat)
  const ids: BodyId[] = ['sun', 'moon', ...PLANETS, ...NAVIGATIONAL_STARS.map((s) => starId(s.name))]
  const out: SkyBody[] = []
  for (const body of ids) {
    const p = bodyPosition(body, utc, opts)
    const { hc, zn } = computeHcZn(at.lat, p.dec, p.gha + at.lon)
    const alt = hc - ((p.hpMin ?? 0) * cosd(hc)) / 60
    if (alt < -1) continue
    // True to apparent: refraction at the apparent altitude, two rounds.
    let app = alt
    for (let i = 0; i < 3; i++) app = alt + refractionMin(Math.max(-1, app)) / 60
    if (app <= 0) continue
    out.push({ body, name: p.name, ...(p.mag === undefined ? {} : { mag: p.mag }), ...(p.starNo === undefined ? {} : { starNo: p.starNo }), altitude: Math.min(90, app), azimuth: zn })
  }
  return out.sort((a, b) => b.altitude - a.altitude)
}

/** Good for a sight: high enough for steady refraction, low enough to swing the arc. */
export const SIGHT_ALTITUDES = [15, 70] as const

/**
 * Three stars or planets for a fix: 15° to 70° high, bearings as near 120° apart as the sky gives, brighter ones
 * first when the cut is alike. Empty when no three stand at least 40° apart.
 */
export function bestThree(sky: readonly SkyBody[]): SkyBody[] {
  const usable = sky.filter((b) => b.body !== 'sun' && b.body !== 'moon' && b.body !== 'star:Polaris' && b.altitude >= SIGHT_ALTITUDES[0] && b.altitude <= SIGHT_ALTITUDES[1])
  let best: SkyBody[] = []
  let bestScore = -Infinity
  for (let i = 0; i < usable.length; i++)
    for (let j = i + 1; j < usable.length; j++)
      for (let k = j + 1; k < usable.length; k++) {
        const three = [usable[i]!, usable[j]!, usable[k]!].sort((a, b) => a.azimuth - b.azimuth)
        const gaps = [three[1]!.azimuth - three[0]!.azimuth, three[2]!.azimuth - three[1]!.azimuth, 360 - three[2]!.azimuth + three[0]!.azimuth]
        const smallest = Math.min(...gaps)
        if (smallest < 40) continue
        const score = smallest - three.reduce((sum, b) => sum + Math.max(-2, b.mag ?? -2) * 8, 0)
        if (score > bestScore) [best, bestScore] = [three, score]
      }
  return best
}
