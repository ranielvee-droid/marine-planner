/**
 * The on-device almanac: GHA, SHA and declination of the navigational bodies for any UTC instant,
 * with semi-diameter, horizontal parallax and the equation of time.
 *
 * Definitions (as used in the Nautical Almanac):
 * - GHA Aries = Greenwich apparent sidereal time (true equinox of date), in degrees.
 * - SHA = 360° − right ascension (apparent, true equinox of date).
 * - GHA of a body = GHA Aries + SHA = GHA Aries − RA, normalised to [0°, 360°).
 * - Dec = apparent geocentric declination, positive north.
 * The methods behind the places are in ephemeris.ts and docs/navigation/method.md.
 */
import { asind, norm180, norm360 } from './angles'
import { STARS, type StarName, type StarRecord } from './data/stars'
import { ghaAriesDeg, kmPerAu, makeAstroTime, moonPlace, planetPlace, raDec, starPlace, sunPlace, type ApparentPlace, type PlanetKey } from './ephemeris'
import { timeScales, type TimeScales } from './time'

export type PlanetId = PlanetKey
export const PLANETS: readonly PlanetId[] = ['venus', 'mars', 'jupiter', 'saturn']
export type { StarName, StarRecord }
export type StarId = `star:${StarName}`
export type BodyId = 'sun' | 'moon' | PlanetId | StarId
export type BodyKind = 'sun' | 'moon' | 'planet' | 'star'

/** The 57 navigational stars (Nautical Almanac numbering 1–57) and Polaris (no. 0). */
export const NAVIGATIONAL_STARS: typeof STARS = STARS

const STAR_BY_NAME = new Map<string, StarRecord>(STARS.map((s) => [s.name, s]))

export function starId(name: StarName): StarId {
  return `star:${name}`
}

export function isBodyId(value: string): value is BodyId {
  if (value === 'sun' || value === 'moon' || (PLANETS as readonly string[]).includes(value)) return true
  return value.startsWith('star:') && STAR_BY_NAME.has(value.slice(5))
}

export function findStar(name: string): StarRecord | undefined {
  return STAR_BY_NAME.get(name)
}

export function bodyKind(body: BodyId): BodyKind {
  if (body === 'sun' || body === 'moon') return body
  if (body.startsWith('star:')) return 'star'
  return 'planet'
}

const PLANET_NAMES: Record<PlanetId, string> = { venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn' }

/** English display name: "Sun", "Moon", "Venus", "Sirius". */
export function bodyName(body: BodyId): string {
  if (body === 'sun') return 'Sun'
  if (body === 'moon') return 'Moon'
  if (body.startsWith('star:')) return body.slice(5)
  return PLANET_NAMES[body as PlanetId]
}

export interface AlmanacOptions {
  /** UT1 − UTC in seconds (|DUT1| < 0.9 s). Default 0: UT1 taken as UTC. */
  dut1Seconds?: number
}

export interface BodyPosition {
  body: BodyId
  kind: BodyKind
  name: string
  time: TimeScales
  /** GHA Aries at the same instant, degrees. */
  ghaAries: number
  /** Greenwich hour angle, degrees [0, 360). */
  gha: number
  /** Apparent declination, degrees, north positive. */
  dec: number
  /** Apparent right ascension, degrees [0, 360). */
  ra: number
  /** Sidereal hour angle = 360° − RA, degrees [0, 360). */
  sha: number
  /** Geocentric distance in au (not for stars). */
  distanceAu?: number
  /** Geocentric distance in km (Moon). */
  distanceKm?: number
  /** Geocentric semi-diameter in arc-minutes (Sun, Moon). */
  sdMin?: number
  /** Equatorial horizontal parallax in arc-minutes (Sun, Moon, planets). */
  hpMin?: number
  /** Visual magnitude (stars). */
  mag?: number
  /** Star number in the Nautical Almanac list (1–57; 0 = Polaris). */
  starNo?: number
  /** Present for stars whose catalogue motion is an approximation. */
  caution?: 'binary-orbit'
}

// Physical constants (see docs/navigation/method.md, "Semi-diameter and parallax").
/** Sun's semi-diameter at 1 au, arcseconds (Meeus, Astronomical Algorithms, ch. 55). */
const SUN_SD_1AU_ARCSEC = 959.63
/** Solar parallax: equatorial horizontal parallax of a body at 1 au, arcseconds (Meeus ch. 40). */
const PARALLAX_1AU_ARCSEC = 8.794
/** Earth's equatorial radius used with the Moon's parallax, km (Meeus ch. 47). */
const EARTH_RADIUS_KM = 6378.14
/** Moon's geocentric semi-diameter constant: s = 358 473 400″ / distance in km (Meeus ch. 55). */
const MOON_SD_KM_ARCSEC = 358_473_400

interface Instant {
  time: TimeScales
  astro: ReturnType<typeof makeAstroTime>
  ghaAries: number
}

function instant(utc: Date, opts?: AlmanacOptions): Instant {
  const time = timeScales(utc, opts?.dut1Seconds ?? 0)
  const astro = makeAstroTime(time.jdUt1, time.jdTt)
  return { time, astro, ghaAries: ghaAriesDeg(astro) }
}

function fromPlace(body: BodyId, at: Instant, place: ApparentPlace): BodyPosition {
  const { ra, dec } = raDec(place.dir)
  return {
    body,
    kind: bodyKind(body),
    name: bodyName(body),
    time: at.time,
    ghaAries: at.ghaAries,
    gha: norm360(at.ghaAries - ra),
    dec,
    ra,
    sha: norm360(-ra),
  }
}

function positionAt(body: BodyId, at: Instant): BodyPosition {
  const { jdTt, jdUt1 } = at.time
  if (body === 'sun') {
    const place = sunPlace(jdTt, at.astro)
    const r = place.distanceAu
    return { ...fromPlace(body, at, place), distanceAu: r, sdMin: SUN_SD_1AU_ARCSEC / r / 60, hpMin: PARALLAX_1AU_ARCSEC / r / 60 }
  }
  if (body === 'moon') {
    const place = moonPlace(jdUt1, jdTt, at.astro)
    const km = place.distanceAu * kmPerAu
    return {
      ...fromPlace(body, at, place),
      distanceAu: place.distanceAu,
      distanceKm: km,
      hpMin: asind(EARTH_RADIUS_KM / km) * 60,
      sdMin: MOON_SD_KM_ARCSEC / km / 60,
    }
  }
  if (body.startsWith('star:')) {
    const star = STAR_BY_NAME.get(body.slice(5))
    if (!star) throw new RangeError(`unknown star ${body}`)
    const pos: BodyPosition = { ...fromPlace(body, at, starPlace(star, jdTt, at.astro)), mag: star.mag, starNo: star.no }
    if (star.caution) pos.caution = star.caution
    return pos
  }
  const planet = body as PlanetId
  if (!PLANET_NAMES[planet]) throw new RangeError(`unknown body ${String(body)}`)
  const place = planetPlace(planet, jdTt, at.astro)
  return { ...fromPlace(body, at, place), distanceAu: place.distanceAu, hpMin: PARALLAX_1AU_ARCSEC / place.distanceAu / 60 }
}

/** GHA, Dec (and SHA, SD, HP where they apply) of one body at a UTC instant. */
export function bodyPosition(body: BodyId, utc: Date, opts?: AlmanacOptions): BodyPosition {
  return positionAt(body, instant(utc, opts))
}

/** GHA Aries in degrees at a UTC instant. */
export function ghaAries(utc: Date, opts?: AlmanacOptions): number {
  return instant(utc, opts).ghaAries
}

export interface EquationOfTime {
  /**
   * Equation of time in minutes of time: apparent solar time − mean solar time.
   * Positive when the Sun crosses the meridian before 12:00 mean time (e.g. early November, about +16 m).
   */
  minutes: number
  /** UT of the Sun's meridian passage at Greenwich ≈ 12h − EoT, in hours. */
  meridianPassageHoursUt: number
}

/**
 * Equation of time from the Sun's GHA: the mean Sun has GHA = 15° × (UT − 12 h), so
 * EoT = GHA(Sun) − 15° × (UT − 12 h), expressed in time (1° = 4 min).
 */
export function equationOfTime(utc: Date, opts?: AlmanacOptions): EquationOfTime {
  const at = instant(utc, opts)
  const sun = positionAt('sun', at)
  const utHours = ((((at.time.jdUt1 - 0.5) % 1) + 1) % 1) * 24
  const minutes = norm180(sun.gha - 15 * (utHours - 12)) * 4
  return { minutes, meridianPassageHoursUt: 12 - minutes / 60 }
}

/** "+16m 25s" / "-14m 03s" for the equation of time. */
export function formatEquationOfTime(minutes: number): string {
  if (!Number.isFinite(minutes)) return ''
  const total = Math.round(Math.abs(minutes) * 60)
  const sign = minutes < 0 && total !== 0 ? '-' : '+'
  return `${sign}${String(Math.floor(total / 60)).padStart(2, '0')}m ${String(total % 60).padStart(2, '0')}s`
}

export interface AlmanacPage {
  time: TimeScales
  ghaAries: number
  sun: BodyPosition
  moon: BodyPosition
  planets: Record<PlanetId, BodyPosition>
  stars: BodyPosition[]
  equationOfTime: EquationOfTime
}

/** Everything at one instant (the "daily page" for that moment), including all 58 stars. */
export function almanacPage(utc: Date, opts?: AlmanacOptions): AlmanacPage {
  const at = instant(utc, opts)
  const sun = positionAt('sun', at)
  const utHours = ((((at.time.jdUt1 - 0.5) % 1) + 1) % 1) * 24
  const eot = norm180(sun.gha - 15 * (utHours - 12)) * 4
  return {
    time: at.time,
    ghaAries: at.ghaAries,
    sun,
    moon: positionAt('moon', at),
    planets: {
      venus: positionAt('venus', at),
      mars: positionAt('mars', at),
      jupiter: positionAt('jupiter', at),
      saturn: positionAt('saturn', at),
    },
    stars: STARS.map((s) => positionAt(starId(s.name), at)),
    equationOfTime: { minutes: eot, meridianPassageHoursUt: 12 - eot / 60 },
  }
}

/**
 * UT of the body's next upper meridian passage over `lonDeg` (east +), searching from `fromUtc`.
 * Iterates t ← t + (−LHA)/rate, the rate measured from the body's own GHA change, so it works for
 * the Sun, Moon, planets and stars. Returns the instant and the position there.
 */
export function meridianPassage(body: BodyId, fromUtc: Date, lonDeg: number, opts?: AlmanacOptions): { utc: Date; position: BodyPosition } {
  const rateDegPerHour = (t: number) => {
    const a = bodyPosition(body, new Date(t), opts).gha
    const b = bodyPosition(body, new Date(t + 600_000), opts).gha
    return norm360(b - a) * 6
  }
  let t = fromUtc.getTime()
  let pos = bodyPosition(body, new Date(t), opts)
  // First jump: to the next time LHA = 0 going forward.
  const rate0 = rateDegPerHour(t)
  t += (norm360(-(pos.gha + lonDeg)) / rate0) * 3_600_000
  for (let i = 0; i < 6; i++) {
    pos = bodyPosition(body, new Date(t), opts)
    const lha = norm180(pos.gha + lonDeg)
    if (Math.abs(lha) < 1e-7) break
    t -= (lha / rateDegPerHour(t)) * 3_600_000
  }
  pos = bodyPosition(body, new Date(t), opts)
  return { utc: new Date(Math.round(t)), position: pos }
}
