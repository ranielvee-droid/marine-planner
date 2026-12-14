/**
 * Geocentric apparent places of the Sun, Moon, planets and stars, as unit vectors and distances
 * in the true equator and equinox of date. almanac.ts turns these into GHA / SHA / Dec.
 *
 * Method (references in docs/navigation/method.md):
 * - Sun and planets: heliocentric positions from the VSOP87B theory (Bretagnon & Francou 1988),
 *   truncated (data/vsop87b.ts). Geocentric vector = planet at (t − light time) minus Earth at t,
 *   with the light time iterated (Meeus, Astronomical Algorithms, ch. 33). The Sun is the origin
 *   of the heliocentric frame, so its geocentric vector is minus the Earth's.
 * - Annual aberration: the direction is shifted by the Earth's velocity divided by the speed of
 *   light (classical first-order aberration; the second-order term is below 0.002″).
 * - Frame: VSOP87 ecliptic J2000 → J2000 mean equator with the rotation published with VSOP87;
 *   then precession (IAU 2006) and nutation (IAU 2000B) to the true equator and equinox of date,
 *   using astronomy-engine's Rotation_EQJ_EQD.
 * - Moon: astronomy-engine's lunar theory (Montenbruck & Pfleger's adaptation of the Improved
 *   Lunar Ephemeris / Brown's theory), evaluated at t − light time. For a geocentric body moving
 *   with the Earth, the annual aberration and the Earth's motion during the light time cancel, so
 *   only the light time is applied.
 * - Stars: catalogue J2000 place moved by proper motion along the tangent plane (space motion),
 *   aberration as above, then precession-nutation. Annual parallax (≤ 0.76″ for Rigil Kentaurus)
 *   and light deflection by the Sun (≤ 0.004″ more than 90° from the Sun) are neglected.
 *
 * Time arguments: Julian Dates in TT (ephemerides) and UT1 (Earth rotation), from time.ts.
 * astronomy-engine is given both explicitly, so its own ΔT model is never used.
 */
import { AstroTime, GeoMoon, Rotation_EQJ_EQD, SiderealTime, KM_PER_AU, C_AUDAY, e_tilt } from 'astronomy-engine'

import { DEG2RAD } from './angles'
import { VSOP87B, type VsopBody, type VsopSeries } from './data/vsop87b'
import type { StarRecord } from './data/stars'
import { JD_J2000 } from './time'

export type Vec3 = readonly [number, number, number]

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: Vec3): number => Math.sqrt(dot(a, a))
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
const unit = (a: Vec3): Vec3 => scale(a, 1 / len(a))

/** An astronomy-engine time with UT1 and TT set explicitly (bypasses its ΔT model). */
export function makeAstroTime(jdUt1: number, jdTt: number): AstroTime {
  const t = new AstroTime(jdUt1 - JD_J2000)
  t.ut = jdUt1 - JD_J2000
  t.tt = jdTt - JD_J2000
  return t
}

// ---------------------------------------------------------------------------------------------
// VSOP87

function sumSeries(series: VsopSeries, tau: number): number {
  let total = 0
  let power = 1
  for (const terms of series) {
    let s = 0
    for (let i = 0; i < terms.length; i += 3) {
      s += (terms[i] as number) * Math.cos((terms[i + 1] as number) + (terms[i + 2] as number) * tau)
    }
    total += s * power
    power *= tau
  }
  return total
}

/**
 * Rotation from the VSOP87 dynamical ecliptic and equinox J2000 to the J2000 mean equator (FK5 /
 * ICRS to within a few milliarcseconds), as published with VSOP87.
 */
function vsopToEquatorial(x: number, y: number, z: number): Vec3 {
  return [
    x + 0.00000044036 * y - 0.000000190919 * z,
    -0.000000479966 * x + 0.917482137087 * y - 0.397776982902 * z,
    0.397776982902 * y + 0.917482137087 * z,
  ]
}

/** Heliocentric position (au, J2000 mean equator) of a VSOP87 body at a TT Julian Date. */
function helio(body: VsopBody, jdTt: number): Vec3 {
  // VSOP87 runs on TDB; TDB − TT is below 2 ms, negligible here.
  const tau = (jdTt - JD_J2000) / 365_250
  const L = sumSeries(body.L, tau)
  const B = sumSeries(body.B, tau)
  const R = sumSeries(body.R, tau)
  const rc = R * Math.cos(B)
  return vsopToEquatorial(rc * Math.cos(L), rc * Math.sin(L), R * Math.sin(B))
}

export type PlanetKey = 'venus' | 'mars' | 'jupiter' | 'saturn'

/** Earth's heliocentric velocity (au/day, J2000 equator), by a central difference over ±0.01 d. */
function earthVelocity(jdTt: number): Vec3 {
  const h = 0.01
  return scale(sub(helio(VSOP87B.earth, jdTt + h), helio(VSOP87B.earth, jdTt - h)), 1 / (2 * h))
}

// ---------------------------------------------------------------------------------------------
// Apparent places

export interface ApparentPlace {
  /** Unit vector, true equator and equinox of date. */
  dir: Vec3
  /** Geocentric distance in au (for the Sun and planets: the light-time-corrected distance). */
  distanceAu: number
}

function toDate(dirJ2000: Vec3, time: AstroTime): Vec3 {
  const r = Rotation_EQJ_EQD(time).rot
  const [x, y, z] = dirJ2000
  // astronomy-engine stores rotations as rot[column][row] (it applies rot[j][i]·v[j]).
  const m = (i: number, j: number) => (r[j] as number[])[i] as number
  return [m(0, 0) * x + m(0, 1) * y + m(0, 2) * z, m(1, 0) * x + m(1, 1) * y + m(1, 2) * z, m(2, 0) * x + m(2, 1) * y + m(2, 2) * z]
}

function aberrate(dir: Vec3, earthVel: Vec3): Vec3 {
  return unit(add(dir, scale(earthVel, 1 / C_AUDAY)))
}

export function sunPlace(jdTt: number, time: AstroTime): ApparentPlace {
  const e = helio(VSOP87B.earth, jdTt)
  const g = scale(e, -1)
  return { dir: toDate(aberrate(unit(g), earthVelocity(jdTt)), time), distanceAu: len(g) }
}

export function planetPlace(planet: PlanetKey, jdTt: number, time: AstroTime): ApparentPlace {
  const e = helio(VSOP87B.earth, jdTt)
  const body = VSOP87B[planet]
  let tau = 0
  let g: Vec3 = [0, 0, 0]
  // Light time: three passes converge far below a millisecond for the planets.
  for (let i = 0; i < 3; i++) {
    g = sub(helio(body, jdTt - tau), e)
    tau = len(g) / C_AUDAY
  }
  return { dir: toDate(aberrate(unit(g), earthVelocity(jdTt)), time), distanceAu: len(g) }
}

export function moonPlace(jdUt1: number, jdTt: number, time: AstroTime): ApparentPlace {
  const g0 = GeoMoon(time)
  const lt = Math.sqrt(g0.x * g0.x + g0.y * g0.y + g0.z * g0.z) / C_AUDAY
  const g = GeoMoon(makeAstroTime(jdUt1 - lt, jdTt - lt))
  const v: Vec3 = [g.x, g.y, g.z]
  return { dir: toDate(unit(v), time), distanceAu: len(v) }
}

/** Milliarcseconds per year → radians per year. */
const MAS = DEG2RAD / 3_600_000

export function starPlace(star: StarRecord, jdTt: number, time: AstroTime): ApparentPlace {
  const ra = star.raHours * 15 * DEG2RAD
  const dec = star.decDeg * DEG2RAD
  const [sa, ca, sd, cd] = [Math.sin(ra), Math.cos(ra), Math.sin(dec), Math.cos(dec)]
  const u0: Vec3 = [cd * ca, cd * sa, sd]
  // Proper motion as a velocity in the tangent plane: μα* along east, μδ along north.
  const east: Vec3 = [-sa, ca, 0]
  const north: Vec3 = [-sd * ca, -sd * sa, cd]
  const years = (jdTt - JD_J2000) / 365.25
  const motion = add(scale(east, star.pmRaCosDecMas * MAS * years), scale(north, star.pmDecMas * MAS * years))
  const u = unit(add(u0, motion))
  return { dir: toDate(aberrate(u, earthVelocity(jdTt)), time), distanceAu: Number.POSITIVE_INFINITY }
}

/**
 * Greenwich apparent sidereal time in degrees (= GHA Aries).
 * GMST = Earth Rotation Angle (from UT1) + a polynomial in TT (IAU 2006 expression, IERS
 * Conventions 2010 §5.5.7); GAST = GMST + equation of the equinoxes (Δψ·cos ε, IAU 2000B nutation
 * from astronomy-engine's e_tilt). Computed here rather than with astronomy-engine's SiderealTime,
 * whose cache is keyed on TT only and would ignore a change of DUT1.
 */
export function ghaAriesDeg(time: AstroTime): number {
  const du = time.ut // days of UT1 from J2000
  const era = 360 * (((0.779057273264 + 0.00273781191135448 * du + (du % 1)) % 1) + 1)
  const t = time.tt / 36_525
  const poly = 0.014506 + ((((-0.0000000368 * t - 0.000029956) * t - 0.00000044) * t + 1.3915817) * t + 4612.156534) * t
  const eqeq = 15 * e_tilt(time).ee // arcseconds
  const gast = (era + (poly + eqeq) / 3600) % 360
  return gast < 0 ? gast + 360 : gast
}

/** astronomy-engine's own GAST, used only by the tests to confirm ghaAriesDeg. */
export function ghaAriesEngine(time: AstroTime): number {
  return SiderealTime(time) * 15
}

/** Right ascension and declination (degrees) of a unit vector. */
export function raDec(dir: Vec3): { ra: number; dec: number } {
  const ra = Math.atan2(dir[1], dir[0]) / DEG2RAD
  const dec = Math.atan2(dir[2], Math.hypot(dir[0], dir[1])) / DEG2RAD
  return { ra: ra < 0 ? ra + 360 : ra, dec }
}

/** Kilometres per astronomical unit (astronomy-engine's IAU value). */
export const kmPerAu = KM_PER_AU
