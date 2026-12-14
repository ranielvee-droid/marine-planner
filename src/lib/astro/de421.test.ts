// @vitest-environment node
/**
 * Third check against JPL's DE421 numerical ephemeris (apparent places computed with Skyfield,
 * stored in testing/de421-reference.json by testing/make-de421-reference.py). Unlike the
 * astronomia cross-check, this does not share the VSOP87 theory with the app, so it checks the
 * planetary theory itself.
 */
import { describe, expect, it } from 'vitest'

import { de421Summary } from './testing/de421Compare'

const summary = de421Summary()
const row = (label: string) => summary.rows.find((r) => r.label === label)!

describe('almanac vs JPL DE421 (Skyfield)', () => {
  it('has the reference data', () => {
    expect(summary.instants).toBe(173)
    expect(summary.starSamples).toBeGreaterThanOrEqual(58 * 15)
  })
  it('GHA Aries (GAST) within 0.02′', () => {
    expect(row('GHA Aries (GAST)').maxRa).toBeLessThan(0.02)
  })
  it.each(['Sun', 'Venus', 'Mars', 'Jupiter', 'Saturn'])('%s RA and Dec within 0.05′', (b) => {
    expect(row(b).maxRa).toBeLessThan(0.05)
    expect(row(b).maxDec).toBeLessThan(0.05)
  })
  it('Moon RA and Dec within 0.1′', () => {
    expect(row('Moon').maxRa).toBeLessThan(0.1)
    expect(row('Moon').maxDec).toBeLessThan(0.1)
  })
  it('stars within 0.02′ on the sky', () => {
    expect(row('58 stars (RA on the sky)').maxRa).toBeLessThan(0.02)
    expect(row('58 stars (RA on the sky)').maxDec).toBeLessThan(0.02)
  })
})
