/**
 * TEST-ONLY hand calculations used to build expected values for the worked examples without
 * calling the functions under test: the independent almanac (astronomia), astronomia's own
 * equatorial → horizontal conversion (Meeus 13.5 / 13.6, azimuth from the south), and the
 * altitude-correction formulas written out again here.
 */
import coord from 'astronomia/coord'

import { timeScales } from '../time'
import { independentPlace } from './compare'
import type { BodyId } from '../almanac'

const D2R = Math.PI / 180

/** Altitude and true azimuth (degrees) from latitude, declination and LHA via astronomia (Meeus ch. 13). */
export function indHorizontal(latDeg: number, decDeg: number, lhaDeg: number): { alt: number; zn: number } {
  // toHorizontal uses H = st − lon − RA with lon positive west; st = 0, lon = 0, RA = −LHA gives H = LHA.
  const eq = new coord.Equatorial(-lhaDeg * D2R, decDeg * D2R)
  const observer = { lat: latDeg * D2R, lon: 0 } as unknown as Parameters<typeof eq.toHorizontal>[0]
  const hz = eq.toHorizontal(observer, 0)
  // Meeus measures azimuth from the south, westward.
  const zn = (((hz.az / D2R + 180) % 360) + 360) % 360
  return { alt: hz.alt / D2R, zn }
}

export interface IndSight {
  gha: number
  dec: number
  lha: number
  alt: number
  zn: number
  sdMin?: number
  hpMin?: number
}

/** Everything the independent route gives for a body seen from a position at a UT. */
export function indSight(body: BodyId, utc: Date, lat: number, lon: number): IndSight {
  const p = independentPlace(body, utc)
  const lha = (((p.gha + lon) % 360) + 360) % 360
  const { alt, zn } = indHorizontal(lat, p.dec, lha)
  const out: IndSight = { gha: p.gha, dec: p.dec, lha, alt, zn }
  if (body === 'sun' && p.distance !== undefined) {
    out.sdMin = 959.63 / p.distance / 60
    out.hpMin = 8.794 / p.distance / 60
  }
  if (body === 'moon' && p.distance !== undefined) {
    out.sdMin = 358_473_400 / p.distance / 60
    out.hpMin = (Math.asin(6378.14 / p.distance) / D2R) * 60
  }
  return out
}

// Correction formulas written out again (see corrections.ts for the method notes).
export const testDip = (hM: number) => 1.76 * Math.sqrt(hM)
export const testRefraction = (haDeg: number) => 1 / Math.tan((haDeg + 7.31 / (haDeg + 4.4)) * D2R)

/**
 * The sextant altitude that would be read for a true (geocentric, centre) altitude, by inverting
 * Ho = Hs − IE − dip − R + SD′ + p with fixed-point iteration.
 */
export function sextantFor(trueAlt: number, o: { heightOfEyeM: number; indexErrorMin: number; limb: 'lower' | 'upper' | 'centre'; sdMin?: number; hpMin?: number; moon?: boolean }): number {
  let ha = trueAlt
  for (let i = 0; i < 50; i++) {
    const r = testRefraction(ha)
    const h = ha - r / 60
    const hp = o.hpMin ?? 0
    const par = (Math.asin(Math.sin((hp / 60) * D2R) * Math.cos(h * D2R)) / D2R) * 60
    let sd = o.sdMin ?? 0
    if (o.moon) sd *= 1 + Math.sin((hp / 60) * D2R) * Math.sin(h * D2R)
    const sdSigned = o.limb === 'lower' ? sd : o.limb === 'upper' ? -sd : 0
    ha = trueAlt + (r - sdSigned - par) / 60
  }
  return ha + (testDip(o.heightOfEyeM) + o.indexErrorMin) / 60
}

/** UT (ms) between t0 and t1 when the body's true altitude at (lat, lon) crosses `targetAlt`, by bisection. */
export function findAltitudeCrossing(body: BodyId, lat: number, lon: number, targetAlt: number, t0: number, t1: number): Date {
  const f = (t: number) => indSight(body, new Date(t), lat, lon).alt - targetAlt
  let a = t0
  let b = t1
  let fa = f(a)
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2
    const fm = f(m)
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m
      fa = fm
    } else b = m
  }
  return new Date((a + b) / 2)
}

export { timeScales }
