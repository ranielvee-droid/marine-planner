// @vitest-environment node
/**
 * Sight reduction: symmetric hand cases, quadrant coverage against an independent formula, and
 * worked examples (Sun, star, Moon) whose expected values come from the independent almanac
 * (astronomia) and astronomia's horizontal-coordinate conversion, not from the code under test.
 * The sextant altitudes are simulated: the true altitude at the ship's actual position, turned
 * into a sextant reading by inverting the corrections (testing/handCalc.ts).
 */
import { describe, expect, it } from 'vitest'

import type { BodyId } from './almanac'
import {
  computeHcZn,
  fixFromLops,
  fixFromSights,
  latitudeByMeridianAltitude,
  latitudeByPolaris,
  lopEndpoints,
  movePosition,
  reduceSight,
  type LatLon,
  type SightInput,
} from './sightReduction'
import { haDiffMin } from './testing/compare'
import { indHorizontal, indSight, sextantFor } from './testing/handCalc'

const D2R = Math.PI / 180

/** Distance in nm between two nearby positions (mid-latitude). */
function distNm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * 60
  const dLon = (((b.lon - a.lon + 540) % 360) - 180) * 60 * Math.cos(((a.lat + b.lat) / 2) * D2R)
  return Math.hypot(dLat, dLon)
}

/** Test-side dead reckoning (own mid-latitude formula, not movePosition). */
function run(p: LatLon, courseDeg: number, nm: number): LatLon {
  const dLat = (nm * Math.cos(courseDeg * D2R)) / 60
  const mid = p.lat + dLat / 2
  return { lat: p.lat + dLat, lon: p.lon + (nm * Math.sin(courseDeg * D2R)) / (60 * Math.cos(mid * D2R)) }
}

interface Simulated {
  input: SightInput
  /** Expected values computed independently. */
  expected: { gha: number; dec: number; lha: number; hc: number; zn: number; ho: number; interceptNm: number }
}

/** A sextant sight of `body` taken from `actual`, to be reduced from `dr`. */
function simulate(body: BodyId, utc: Date, actual: LatLon, dr: LatLon, o: { heightOfEyeM: number; indexErrorMin: number; limb: 'lower' | 'upper' | 'centre' }): Simulated {
  const truth = indSight(body, utc, actual.lat, actual.lon)
  const hs = sextantFor(truth.alt, { ...o, ...(truth.sdMin !== undefined ? { sdMin: truth.sdMin } : {}), ...(truth.hpMin !== undefined ? { hpMin: truth.hpMin } : {}), moon: body === 'moon' })
  const fromDr = indSight(body, utc, dr.lat, dr.lon)
  return {
    input: { body, utc, dr, sextant: { hs, indexErrorMin: o.indexErrorMin, heightOfEyeM: o.heightOfEyeM, limb: o.limb } },
    expected: { gha: fromDr.gha, dec: fromDr.dec, lha: fromDr.lha, hc: fromDr.alt, zn: fromDr.zn, ho: truth.alt, interceptNm: (truth.alt - fromDr.alt) * 60 },
  }
}

function checkAgainstExpected(sim: Simulated) {
  const r = reduceSight(sim.input)
  const e = sim.expected
  expect(Math.abs(haDiffMin(r.gha, e.gha))).toBeLessThan(0.1)
  expect(Math.abs(r.dec - e.dec) * 60).toBeLessThan(0.1)
  expect(Math.abs(haDiffMin(r.lha, e.lha))).toBeLessThan(0.1)
  expect(Math.abs(r.hc - e.hc) * 60).toBeLessThan(0.1)
  expect(Math.abs(r.zn - e.zn)).toBeLessThan(0.05)
  expect(Math.abs(r.ho - e.ho) * 60).toBeLessThan(0.1)
  expect(Math.abs(r.interceptNm - e.interceptNm)).toBeLessThan(0.2)
  expect(r.direction).toBe(e.interceptNm >= 0 ? 'toward' : 'away')
  return r
}

describe('computeHcZn: symmetric and hand cases', () => {
  it('observer on the equator, body on the meridian at dec 0: in the zenith', () => {
    const r = computeHcZn(0, 0, 0)
    expect(r.hc).toBeCloseTo(90, 9)
    expect(r.warnings[0]).toMatch(/zenith/)
  })
  it('on the meridian: Hc = 90° − |L − d|, Zn 000° or 180°', () => {
    expect(computeHcZn(0, 10, 0).hc).toBeCloseTo(80, 9)
    expect(computeHcZn(0, 10, 0).zn).toBeCloseTo(0, 9)
    expect(computeHcZn(40, 20, 0).hc).toBeCloseTo(70, 9)
    expect(computeHcZn(40, 20, 0).zn).toBeCloseTo(180, 9)
    expect(computeHcZn(-40, 20, 0).hc).toBeCloseTo(30, 9)
    expect(computeHcZn(-40, 20, 0).zn).toBeCloseTo(0, 9)
  })
  it('dec 0 from the equator: on the horizon at LHA 90° (west, 270°) and 270° (east, 090°)', () => {
    expect(computeHcZn(0, 0, 90).hc).toBeCloseTo(0, 9)
    expect(computeHcZn(0, 0, 90).zn).toBeCloseTo(270, 9)
    expect(computeHcZn(0, 0, 270).zn).toBeCloseTo(90, 9)
  })
  it('LHA x and 360° − x give the same Hc and mirror-image azimuths', () => {
    for (const [lat, dec, lha] of [
      [35, 12, 30],
      [-20, -5, 75],
      [60, -15, 140],
    ] as const) {
      const a = computeHcZn(lat, dec, lha)
      const b = computeHcZn(lat, dec, 360 - lha)
      expect(a.hc).toBeCloseTo(b.hc, 9)
      expect(a.zn + b.zn).toBeCloseTo(360, 9)
    }
  })
  it('agrees with astronomia’s horizontal conversion in all quadrants', () => {
    for (let lat = -70; lat <= 70; lat += 35) {
      for (let dec = -60; dec <= 60; dec += 30) {
        for (let lha = 5; lha < 360; lha += 40) {
          const r = computeHcZn(lat, dec, lha)
          const ind = indHorizontal(lat, dec, lha)
          expect(Math.abs(r.hc - ind.alt) * 60).toBeLessThan(1e-6)
          if (Math.abs(ind.alt) < 89) expect(Math.abs(haDiffMin(r.zn, ind.zn))).toBeLessThan(1e-6)
        }
      }
    }
  })
  it('names the azimuth angle', () => {
    expect(computeHcZn(40, 20, 30).zName).toMatch(/^N \d+\.\d° W$/)
    expect(computeHcZn(40, 20, 330).zName).toMatch(/^N \d+\.\d° E$/)
  })
})

describe('worked example 1: Sun, lower limb, morning', () => {
  const utc = new Date(Date.UTC(2026, 5, 21, 8, 30))
  const actual = { lat: 36.25, lon: -15.4 }
  const dr = { lat: 36 + 20 / 60, lon: -15.5 }
  const sim = simulate('sun', utc, actual, dr, { heightOfEyeM: 15, indexErrorMin: 1.2, limb: 'lower' })

  it('matches the independent GHA, Dec, LHA, Hc, Zn, Ho and intercept', () => {
    const r = checkAgainstExpected(sim)
    expect(r.hc).toBeGreaterThan(20)
    expect(r.hc).toBeLessThan(40)
  })
  it('shows every step, in order', () => {
    const keys = reduceSight(sim.input).steps.map((s) => s.key)
    expect(keys).toEqual([
      'utc',
      'dr',
      'gha',
      'dec',
      'lha',
      'hs',
      'indexCorrection',
      'dip',
      'ha',
      'refraction',
      'semiDiameter',
      'parallax',
      'totalCorrection',
      'ho',
      'formulaHc',
      'hc',
      'formulaZn',
      'z',
      'zn',
      'intercept',
      'interceptPoint',
      'lopDirection',
    ])
  })
  it('the intercept point lies on the position line through the actual position (within 0.1 nm)', () => {
    const r = reduceSight(sim.input)
    // Distance of the actual position from the line, measured along Zn.
    const dx = (((actual.lon - r.lop.point.lon + 540) % 360) - 180) * 60 * Math.cos(actual.lat * D2R)
    const dy = (actual.lat - r.lop.point.lat) * 60
    const along = dx * Math.sin(r.zn * D2R) + dy * Math.cos(r.zn * D2R)
    expect(Math.abs(along)).toBeLessThan(0.1)
    expect(r.lop.direction).toBeCloseTo((r.zn + 90) % 180, 9)
    const [a, b] = lopEndpoints(r.lop, 10)
    expect(distNm(a, b)).toBeCloseTo(20, 1)
  })
})

describe('worked example 2: star (Aldebaran), evening twilight', () => {
  const utc = new Date(Date.UTC(2026, 0, 15, 20, 20))
  const actual = { lat: 25.0, lon: -30.0 }
  const dr = { lat: 25.1, lon: -29.85 }
  const sim = simulate('star:Aldebaran', utc, actual, dr, { heightOfEyeM: 18, indexErrorMin: -0.8, limb: 'centre' })
  it('matches the independent values', () => {
    const r = checkAgainstExpected(sim)
    expect(r.steps.find((s) => s.key === 'sha')?.label).toBe('SHA Aldebaran')
    expect(r.steps.find((s) => s.key === 'ghaAries')).toBeDefined()
    expect(r.steps.some((s) => s.key === 'semiDiameter' || s.key === 'parallax')).toBe(false)
  })
})

describe('worked example 3: Moon, lower limb', () => {
  const utc = new Date(Date.UTC(2026, 2, 20, 12, 0))
  const actual = { lat: 25.0, lon: -30.0 }
  const dr = { lat: 24.9, lon: -30.2 }
  const sim = simulate('moon', utc, actual, dr, { heightOfEyeM: 20, indexErrorMin: 0.5, limb: 'lower' })
  it('matches the independent values (augmented SD, HP parallax)', () => {
    const r = checkAgainstExpected(sim)
    expect(r.steps.some((s) => s.key === 'sdAugmented')).toBe(true)
    expect(r.correction!.parts.parallax).toBeGreaterThan(25)
  })
})

describe('fix from several lines', () => {
  const utc = new Date(Date.UTC(2026, 0, 15, 20, 20))
  const actual = { lat: 25.0, lon: -30.0 }
  const dr = { lat: 25.15, lon: -30.2 }
  const stars = ['star:Capella', 'star:Diphda', 'star:Markab', 'star:Aldebaran'] as const
  const sights = stars.map((b) => simulate(b, utc, actual, dr, { heightOfEyeM: 18, indexErrorMin: 0, limb: 'centre' }).input)

  it('four stars: least-squares fix on the actual position, tiny residuals', () => {
    const fix = fixFromSights(sights)
    expect(distNm(fix.position, actual)).toBeLessThan(0.1)
    expect(fix.rmsNm).toBeLessThan(0.1)
    expect(fix.ellipse.basis).toBe('residuals')
    expect(fix.maxAngleOfCutDeg).toBeGreaterThan(60)
    expect(fix.warnings).toEqual([])
    expect(fix.steps.some((s) => s.key === 'fix')).toBe(true)
  })

  it('two lines: exact intersection with an assumed-accuracy ellipse', () => {
    const r1 = reduceSight(sights[0]!)
    const r2 = reduceSight(sights[1]!)
    const fix = fixFromLops([r1.lop, r2.lop])
    expect(fix.residualsNm.every((x) => Math.abs(x) < 1e-9)).toBe(true)
    expect(fix.ellipse.basis).toBe('assumed')
    expect(distNm(fix.position, actual)).toBeLessThan(0.3)
  })

  it('a large DR error is removed by iterating the reductions from the fix', () => {
    const far = sights.map((s) => ({ ...s, dr: { lat: 25.6, lon: -30.7 } }))
    const once = fixFromSights(far, { maxIterations: 1 })
    const iterated = fixFromSights(far)
    expect(distNm(iterated.position, actual)).toBeLessThan(0.1)
    expect(distNm(once.position, actual)).toBeGreaterThan(distNm(iterated.position, actual))
    expect(iterated.iterations).toBeGreaterThan(1)
  })

  it('ellipse of two perpendicular lines with 1 nm accuracy is a 1 nm circle', () => {
    const p = { lat: 10, lon: 20 }
    const fix = fixFromLops([
      { point: p, zn: 0, direction: 90 },
      { point: p, zn: 90, direction: 0 },
    ])
    expect(fix.ellipse.semiMajorNm).toBeCloseTo(1, 9)
    expect(fix.ellipse.semiMinorNm).toBeCloseTo(1, 9)
  })

  it('ellipse is elongated along the lines when they cut at a small angle', () => {
    const p = { lat: 10, lon: 20 }
    const fix = fixFromLops([
      { point: p, zn: 80, direction: 170 },
      { point: p, zn: 100, direction: 10 },
    ])
    expect(fix.ellipse.semiMajorNm).toBeGreaterThan(4)
    // Major axis north–south (along both lines, which run near 000°/180°).
    expect(Math.min(fix.ellipse.orientationDeg, 180 - fix.ellipse.orientationDeg)).toBeLessThan(1)
    expect(fix.warnings[0]).toMatch(/angle of cut/)
  })

  it('refuses parallel lines and a single line', () => {
    const p = { lat: 10, lon: 20 }
    expect(() => fixFromLops([{ point: p, zn: 10, direction: 100 }])).toThrow()
    expect(() =>
      fixFromLops([
        { point: p, zn: 10, direction: 100 },
        { point: { lat: 10.1, lon: 20 }, zn: 190, direction: 100 },
      ]),
    ).toThrow(/parallel/)
  })
})

describe('running fix: Sun morning sight and noon sight', () => {
  const course = 45
  const speed = 12
  const tAm = new Date(Date.UTC(2026, 5, 21, 8, 30))
  const tNoon = new Date(Date.UTC(2026, 5, 21, 13, 0))
  const actualNoon = { lat: 36.25, lon: -15.4 }
  const actualAm = run(actualNoon, course + 180, speed * 4.5)
  const drAm = run(actualAm, 300, 6)
  const drNoon = run(drAm, course, speed * 4.5)
  const am = simulate('sun', tAm, actualAm, drAm, { heightOfEyeM: 15, indexErrorMin: 0, limb: 'lower' })
  const noon = simulate('sun', tNoon, actualNoon, drNoon, { heightOfEyeM: 15, indexErrorMin: 0, limb: 'lower' })
  it('recovers the position at the second sight', () => {
    const fix = fixFromSights([am.input, noon.input], { runTo: { utc: tNoon, courseDeg: course, speedKn: speed } })
    expect(distNm(fix.position, actualNoon)).toBeLessThan(0.2)
    expect(fix.steps.some((s) => s.key === 'run0')).toBe(true)
  })
})

describe('latitude by meridian altitude and by Polaris', () => {
  it('body bearing south: L = d + z; north: L = d − z; lower transit: L = Ho + p', () => {
    expect(latitudeByMeridianAltitude({ ho: 60, dec: 10, bearing: 'S' }).lat).toBeCloseTo(40, 9)
    expect(latitudeByMeridianAltitude({ ho: 60, dec: 10, bearing: 'N' }).lat).toBeCloseTo(-20, 9)
    expect(latitudeByMeridianAltitude({ ho: 70, dec: -23, bearing: 'N' }).lat).toBeCloseTo(-43, 9)
    expect(latitudeByMeridianAltitude({ ho: 10, dec: 70, bearing: 'N', transit: 'lower' }).lat).toBeCloseTo(30, 9)
  })
  it('noon Sun sight from the simulated meridian altitude gives the actual latitude', () => {
    const lat = 36.25
    const lon = -15.4
    // Find the meridian passage by the independent route: LHA = 0.
    let t = Date.UTC(2026, 5, 21, 13, 0)
    for (let i = 0; i < 5; i++) {
      const s = indSight('sun', new Date(t), lat, lon)
      t -= (((s.lha + 540) % 360) - 180) / 15 * 3_600_000
    }
    const s = indSight('sun', new Date(t), lat, lon)
    const r = latitudeByMeridianAltitude({ ho: s.alt, dec: s.dec, bearing: 'S' })
    expect(Math.abs(r.lat - lat) * 60).toBeLessThan(0.05)
  })
  it('Polaris: the direct solution recovers the latitude', () => {
    const utc = new Date(Date.UTC(2026, 0, 15, 20, 20))
    for (const lat of [5, 25, 45, 60]) {
      const s = indSight('star:Polaris', utc, lat, -30)
      const r = latitudeByPolaris({ ho: s.alt, utc, lon: -30 })
      expect(Math.abs(r.lat - lat) * 60).toBeLessThan(0.05)
      expect(Math.abs(r.lat - s.alt)).toBeLessThan(1)
    }
  })
})

describe('plane sailing helper', () => {
  it('moves 60 nm north = 1° of latitude; 60 nm east at 60° N = 2° of longitude', () => {
    expect(movePosition({ lat: 0, lon: 0 }, 0, 60).lat).toBeCloseTo(1, 9)
    expect(movePosition({ lat: 60, lon: 0 }, 90, 60).lon).toBeCloseTo(2, 6)
  })
})
