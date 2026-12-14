/**
 * TEST-ONLY independent almanac, built on the `astronomia` package (MIT; a port of the Meeus
 * Astronomical Algorithms methods with the full VSOP87B and ELP/MPP02 series). Used by the
 * cross-check tests and the report generator; never imported by app code.
 *
 * Independent of the app's pipeline at every step except the star catalogue numbers and the
 * shared VSOP87 theory for the Sun and planets (the app evaluates its own truncated copy):
 * - sidereal time: IAU 1982 GMST + nutation in RA (Meeus ch. 12), not the ERA-based IAU 2006 form;
 * - precession: IAU 1976 (Meeus ch. 21), not IAU 2006; nutation: IAU 1980 (Meeus ch. 22), not 2000B;
 * - aberration: ecliptic formula for the Sun and planets (Meeus ch. 23, 25), Ron–Vondrák for stars;
 * - Moon: ELP/MPP02 (Chapront & Francou), not the Brown / Improved Lunar Ephemeris theory.
 * The same ΔT and UT1 are passed in (they are inputs of the problem, not part of an ephemeris).
 */
import apparent from 'astronomia/apparent'
import base from 'astronomia/base'
import coord from 'astronomia/coord'
import elliptic from 'astronomia/elliptic'
import elp from 'astronomia/elp'
import nutation from 'astronomia/nutation'
import planetposition from 'astronomia/planetposition'
import precess from 'astronomia/precess'
import sexa from 'astronomia/sexagesimal'
import sidereal from 'astronomia/sidereal'
import solar from 'astronomia/solar'
import elpMppDe from 'astronomia/data/elpMppDe'
import vsop87Bearth from 'astronomia/data/vsop87Bearth'
import vsop87Bjupiter from 'astronomia/data/vsop87Bjupiter'
import vsop87Bmars from 'astronomia/data/vsop87Bmars'
import vsop87Bsaturn from 'astronomia/data/vsop87Bsaturn'
import vsop87Bvenus from 'astronomia/data/vsop87Bvenus'

import type { StarRecord } from '../data/stars'

const R2D = 180 / Math.PI
// The package's data typings are looser than its constructor typings; the data are the right shape.
type PlanetSeries = ConstructorParameters<typeof planetposition.Planet>[0]
type ElpData = ConstructorParameters<typeof elp.Moon>[0]
const vsop = (data: unknown) => new planetposition.Planet(data as PlanetSeries)
const earth = vsop(vsop87Bearth)
const planets = {
  venus: vsop(vsop87Bvenus),
  mars: vsop(vsop87Bmars),
  jupiter: vsop(vsop87Bjupiter),
  saturn: vsop(vsop87Bsaturn),
}
const moon = new elp.Moon(elpMppDe as unknown as ElpData)

export interface IndependentPlace {
  gha: number
  dec: number
  ra: number
  /** Distance in au (Sun), km (Moon). */
  distance?: number
}

const n360 = (d: number) => ((d % 360) + 360) % 360

/** GAST in degrees (Meeus ch. 12) for a UT1 Julian Date. */
export function indGhaAries(jdUt1: number): number {
  return sidereal.apparent(jdUt1) / 240
}

function finish(raRad: number, decRad: number, jdUt1: number, distance?: number): IndependentPlace {
  const ra = n360(raRad * R2D)
  const p: IndependentPlace = { gha: n360(indGhaAries(jdUt1) - ra), dec: decRad * R2D, ra }
  if (distance !== undefined) p.distance = distance
  return p
}

export function indSun(jdUt1: number, jdTt: number): IndependentPlace {
  const c = solar.apparentEquatorialVSOP87(earth, jdTt)
  return finish(c.ra, c.dec, jdUt1, c.range)
}

export function indPlanet(planet: keyof typeof planets, jdUt1: number, jdTt: number): IndependentPlace {
  const c = elliptic.position(planets[planet], earth, jdTt)
  return finish(c.ra, c.dec, jdUt1)
}

export function indMoon(jdUt1: number, jdTt: number): IndependentPlace {
  const tau = moon.lightTime(jdTt)
  const p = moon.positionXYZ(jdTt - tau) // inertial mean ecliptic and equinox J2000, km
  const lon = Math.atan2(p.y, p.x)
  const lat = Math.atan2(p.z, Math.hypot(p.x, p.y))
  const range = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z)
  const ofDate = precess.eclipticPosition(new coord.Ecliptic(lon, lat), 2000, base.JDEToJulianYear(jdTt), new sexa.HourAngle(0), new sexa.Angle(0))
  const [dpsi, deps] = nutation.nutation(jdTt) as [number, number]
  const eq = new coord.Ecliptic(ofDate.lon + dpsi, ofDate.lat).toEquatorial(nutation.meanObliquity(jdTt) + deps)
  return finish(eq.ra, eq.dec, jdUt1, range)
}

export function indStar(star: StarRecord, jdUt1: number, jdTt: number): IndependentPlace & { sha: number } {
  const ra0 = (star.raHours * 15) / R2D
  const dec0 = star.decDeg / R2D
  const masToRad = 1 / (3_600_000 * R2D)
  const mRa = new sexa.HourAngle((star.pmRaCosDecMas * masToRad) / Math.cos(dec0))
  const mDec = new sexa.Angle(star.pmDecMas * masToRad)
  const epoch = base.JDEToJulianYear(jdTt)
  const eq = apparent.positionRonVondrak(new coord.Equatorial(ra0, dec0), epoch, mRa, mDec)
  const p = finish(eq.ra, eq.dec, jdUt1)
  return { ...p, sha: n360(-p.ra) }
}
