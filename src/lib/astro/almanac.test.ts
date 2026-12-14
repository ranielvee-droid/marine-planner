// @vitest-environment node
/** Hand-checkable sanity tests of the almanac. */
import planetposition from 'astronomia/planetposition'
import solstice from 'astronomia/solstice'
import vsop87Bearth from 'astronomia/data/vsop87Bearth'
import { SetDeltaTFunction, DeltaT_EspenakMeeus } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'

import {
  almanacPage,
  bodyName,
  bodyPosition,
  equationOfTime,
  findStar,
  formatEquationOfTime,
  ghaAries,
  isBodyId,
  meridianPassage,
  NAVIGATIONAL_STARS,
  starId,
} from './almanac'
import { makeAstroTime, ghaAriesDeg, ghaAriesEngine } from './ephemeris'
import { haDiffMin } from './testing/compare'
import { timeScales } from './time'

const earth = new planetposition.Planet(vsop87Bearth as unknown as ConstructorParameters<typeof planetposition.Planet>[0])
/** Equinox / solstice instant (UTC) from astronomia (VSOP87, independent of the app), JDE → UTC. */
function season(fn: 'march2' | 'june2' | 'september2' | 'december2', year: number): Date {
  const jde = solstice[fn](year, earth)
  return new Date((jde - 2440587.5 - 69.184 / 86400) * 86_400_000)
}

describe('Sun declination at the equinoxes and solstices', () => {
  it.each([2024, 2026, 2029])('%i: Dec ≈ 0 at both equinoxes', (y) => {
    expect(Math.abs(bodyPosition('sun', season('march2', y)).dec) * 60).toBeLessThan(0.05)
    expect(Math.abs(bodyPosition('sun', season('september2', y)).dec) * 60).toBeLessThan(0.05)
  })
  it.each([2024, 2026, 2029])('%i: Dec ≈ ±23.44° at the solstices', (y) => {
    expect(bodyPosition('sun', season('june2', y)).dec).toBeCloseTo(23.44, 2)
    expect(bodyPosition('sun', season('december2', y)).dec).toBeCloseTo(-23.44, 2)
  })
})

describe('GHA Aries', () => {
  it('advances about 15.041° per hour (sidereal rate)', () => {
    const t = new Date(Date.UTC(2026, 4, 1, 0))
    const rate = ((ghaAries(new Date(t.getTime() + 3_600_000)) - ghaAries(t) + 360) % 360) / 1
    expect(rate).toBeCloseTo(15.0411, 3)
  })
  it('advances about 0.9856° per day at the same UT (one sidereal day is 3m 56s shorter)', () => {
    const a = ghaAries(new Date(Date.UTC(2026, 4, 1)))
    const b = ghaAries(new Date(Date.UTC(2026, 4, 2)))
    expect((b - a + 360) % 360).toBeCloseTo(0.9856, 3)
  })
  it('the explicit GAST agrees with astronomy-engine’s SiderealTime', () => {
    const t = timeScales(new Date(Date.UTC(2027, 2, 3, 4, 5, 6)))
    const at = makeAstroTime(t.jdUt1, t.jdTt)
    expect(Math.abs(haDiffMin(ghaAriesDeg(at), ghaAriesEngine(at)))).toBeLessThan(0.001)
  })
  it('DUT1 moves GHA by 15″ per second of time', () => {
    const t = new Date(Date.UTC(2026, 0, 1, 12))
    const d = haDiffMin(ghaAries(t, { dut1Seconds: 0.5 }), ghaAries(t))
    expect(d).toBeCloseTo(0.5 * 0.25 * 1.0027379, 3)
  })
})

describe('stars', () => {
  it('has the 57 numbered navigational stars and Polaris', () => {
    expect(NAVIGATIONAL_STARS).toHaveLength(58)
    expect(new Set(NAVIGATIONAL_STARS.map((s) => s.no))).toEqual(new Set(Array.from({ length: 58 }, (_, i) => i)))
    expect(findStar('Sirius')?.no).toBe(18)
    expect(findStar('Alpheratz')?.no).toBe(1)
    expect(findStar('Markab')?.no).toBe(57)
  })
  it('Polaris Dec about 89.3°–89.4° (N 89° 22′ in 2026)', () => {
    const p = bodyPosition('star:Polaris', new Date(Date.UTC(2026, 5, 1)))
    expect(p.dec).toBeGreaterThan(89.3)
    expect(p.dec).toBeLessThan(89.4)
  })
  it('GHA star = GHA Aries + SHA', () => {
    const p = bodyPosition('star:Vega', new Date(Date.UTC(2026, 7, 9, 21)))
    expect(haDiffMin(p.gha, p.ghaAries + p.sha)).toBeCloseTo(0, 9)
  })
  it('a star’s SHA changes by well under 0.5′ in a month (precession, aberration, nutation)', () => {
    const a = bodyPosition('star:Spica', new Date(Date.UTC(2026, 2, 1)))
    const b = bodyPosition('star:Spica', new Date(Date.UTC(2026, 3, 1)))
    expect(Math.abs(haDiffMin(a.sha, b.sha))).toBeLessThan(0.5)
  })
  it('marks the two binaries with a caution', () => {
    expect(bodyPosition('star:Sirius', new Date()).caution).toBe('binary-orbit')
    expect(bodyPosition('star:Rigil Kentaurus', new Date()).caution).toBe('binary-orbit')
    expect(bodyPosition('star:Vega', new Date()).caution).toBeUndefined()
  })
})

describe('semi-diameter and horizontal parallax', () => {
  it('Sun SD about 16.3′ in early January and about 15.8′ in early July', () => {
    const jan = bodyPosition('sun', new Date(Date.UTC(2026, 0, 3, 12))).sdMin!
    const jul = bodyPosition('sun', new Date(Date.UTC(2026, 6, 6, 12))).sdMin!
    expect(jan).toBeGreaterThan(16.2)
    expect(jan).toBeLessThan(16.35)
    expect(jul).toBeGreaterThan(15.7)
    expect(jul).toBeLessThan(15.85)
  })
  it('Sun HP about 0.15′', () => {
    expect(bodyPosition('sun', new Date(Date.UTC(2026, 3, 1))).hpMin).toBeCloseTo(0.147, 2)
  })
  it('Moon HP stays within 53.9′–61.5′ and SD ≈ 0.2725 × HP over a month', () => {
    for (let d = 1; d <= 30; d++) {
      const m = bodyPosition('moon', new Date(Date.UTC(2026, 9, d)))
      expect(m.hpMin!).toBeGreaterThan(53.9)
      expect(m.hpMin!).toBeLessThan(61.5)
      expect(m.sdMin! / m.hpMin!).toBeCloseTo(0.2725, 3)
    }
  })
  it('Venus HP is largest near inferior conjunction (up to about 0.5′) and Mars’s up to about 0.4′', () => {
    const v = bodyPosition('venus', new Date(Date.UTC(2025, 2, 23))) // inferior conjunction March 2025
    expect(v.hpMin!).toBeGreaterThan(0.45)
    expect(v.hpMin!).toBeLessThan(0.6)
    const m = bodyPosition('mars', new Date(Date.UTC(2027, 1, 20)))
    expect(m.hpMin!).toBeGreaterThan(0.05)
    expect(m.hpMin!).toBeLessThan(0.4)
  })
})

describe('equation of time', () => {
  it('about +16.4 min in early November and about −14.2 min in mid-February', () => {
    expect(equationOfTime(new Date(Date.UTC(2026, 10, 3, 12))).minutes).toBeCloseTo(16.45, 0)
    expect(equationOfTime(new Date(Date.UTC(2026, 1, 11, 12))).minutes).toBeCloseTo(-14.2, 0)
  })
  it('crosses zero in mid-April, mid-June, early September and late December', () => {
    for (const [m, d] of [
      [3, 15],
      [5, 13],
      [8, 1],
      [11, 25],
    ] as const) {
      expect(Math.abs(equationOfTime(new Date(Date.UTC(2026, m, d, 12))).minutes)).toBeLessThan(1)
    }
  })
  it('meridian passage at Greenwich = 12h − EoT, and agrees with the LHA search', () => {
    const t = new Date(Date.UTC(2026, 10, 3, 0))
    const eot = equationOfTime(new Date(Date.UTC(2026, 10, 3, 12)))
    const mp = meridianPassage('sun', t, 0)
    const hours = (mp.utc.getTime() - t.getTime()) / 3_600_000
    expect(hours).toBeCloseTo(eot.meridianPassageHoursUt, 2)
    expect(Math.abs(haDiffMin(mp.position.gha, 0))).toBeLessThan(0.01)
  })
  it('formats with sign, minutes and seconds', () => {
    expect(formatEquationOfTime(16.4)).toBe('+16m 24s')
    expect(formatEquationOfTime(-14.25)).toBe('-14m 15s')
    expect(formatEquationOfTime(-0.001)).toBe('+00m 00s')
  })
})

describe('time handling', () => {
  it('uses TT − UTC = 69.184 s from the leap-second count since 2017', () => {
    const t = timeScales(new Date(Date.UTC(2026, 0, 1)))
    expect(t.deltaT).toBeCloseTo(69.184, 6)
    expect(t.deltaTSource).toBe('leap-seconds')
    expect((t.jdTt - t.jdUt1) * 86400).toBeCloseTo(69.184, 3)
  })
  it('ΔT = (TT − UTC) − DUT1', () => {
    expect(timeScales(new Date(Date.UTC(2026, 0, 1)), 0.3).deltaT).toBeCloseTo(68.884, 6)
  })
  it('uses 36 s of leap seconds in 2016 and the polynomial before 1999', () => {
    expect(timeScales(new Date(Date.UTC(2016, 5, 1))).deltaT).toBeCloseTo(68.184, 6)
    expect(timeScales(new Date(Date.UTC(1990, 0, 1))).deltaTSource).toBe('polynomial')
  })
  it('does not depend on astronomy-engine’s global ΔT model', () => {
    const t = new Date(Date.UTC(2026, 6, 1, 3))
    const before = bodyPosition('moon', t)
    SetDeltaTFunction(() => 500)
    try {
      const after = bodyPosition('moon', t)
      expect(after.gha).toBe(before.gha)
      expect(after.dec).toBe(before.dec)
    } finally {
      SetDeltaTFunction(DeltaT_EspenakMeeus)
    }
  })
  it('rejects an invalid date and a DUT1 over a second', () => {
    expect(() => bodyPosition('sun', new Date(Number.NaN))).toThrow()
    expect(() => bodyPosition('sun', new Date(), { dut1Seconds: 2 })).toThrow()
  })
})

describe('ids and the page', () => {
  it('validates body ids and names them', () => {
    expect(isBodyId('sun')).toBe(true)
    expect(isBodyId('star:Vega')).toBe(true)
    expect(isBodyId('star:Nope')).toBe(false)
    expect(isBodyId('pluto')).toBe(false)
    expect(bodyName('jupiter')).toBe('Jupiter')
    expect(bodyName(starId('Kaus Australis'))).toBe('Kaus Australis')
  })
  it('the almanac page has every body at one instant', () => {
    const page = almanacPage(new Date(Date.UTC(2026, 5, 21, 12)))
    expect(page.stars).toHaveLength(58)
    expect(page.sun.gha).toBeCloseTo(bodyPosition('sun', new Date(Date.UTC(2026, 5, 21, 12))).gha, 9)
    expect(page.planets.saturn.name).toBe('Saturn')
    expect(page.equationOfTime.minutes).toBeCloseTo(equationOfTime(new Date(Date.UTC(2026, 5, 21, 12))).minutes, 9)
  })
})
