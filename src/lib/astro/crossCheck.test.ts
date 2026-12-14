// @vitest-environment node
/**
 * Validation against the independent implementation (testing/independent.ts, astronomia):
 * 42 dates over 2024–2030 at 00, 06, 12 and 18 UT; the Sun, Moon, Aries, the four planets and
 * all 58 stars. Limits from the owner's plan: GHA, SHA and Dec within 0.1′, the Moon within 0.2′.
 */
import { describe, expect, it } from 'vitest'

import { crossCheck, type DiffStats } from './testing/compare'
import { crossCheckInstants } from './testing/instants'

const instants = crossCheckInstants()
const report = crossCheck(instants)

describe('almanac vs independent implementation (168 instants, 2024–2030)', () => {
  it('covers at least 40 dates at 00/06/12/18 UT', () => {
    expect(instants.length).toBeGreaterThanOrEqual(160)
    expect(new Set(instants.map((d) => d.toISOString().slice(0, 10))).size).toBeGreaterThanOrEqual(40)
    expect(new Set(instants.map((d) => d.getUTCHours()))).toEqual(new Set([0, 6, 12, 18]))
    expect(instants[0]!.getUTCFullYear()).toBe(2024)
    expect(instants.at(-1)!.getUTCFullYear()).toBe(2030)
  })

  it('GHA Aries within 0.1′', () => {
    expect(report.aries.maxGha).toBeLessThan(0.1)
  })

  it.each(['sun', 'venus', 'mars', 'jupiter', 'saturn'])('%s GHA and Dec within 0.1′', (b) => {
    const s = report.bodies[b]!
    expect(s.maxGha).toBeLessThan(0.1)
    expect(s.maxDec).toBeLessThan(0.1)
  })

  it('Moon GHA and Dec within 0.2′', () => {
    const s = report.bodies.moon!
    expect(s.maxGha).toBeLessThan(0.2)
    expect(s.maxDec).toBeLessThan(0.2)
  })

  it('57 stars: SHA and Dec within 0.1′', () => {
    expect(report.stars57.n).toBe(57 * instants.length)
    expect(report.stars57.maxGha).toBeLessThan(0.1)
    expect(report.stars57.maxDec).toBeLessThan(0.1)
  })

  it('Polaris: Dec within 0.1′ and SHA within 0.1′ on the sky (SHA × cos Dec)', () => {
    const s = report.bodies.Polaris!
    expect(s.maxDec).toBeLessThan(0.1)
    expect(s.maxShaOnSky!).toBeLessThan(0.1)
  })

  it('prints the max / RMS table', () => {
    const rows: [string, DiffStats][] = [
      ['Aries', report.aries],
      ...['sun', 'moon', 'venus', 'mars', 'jupiter', 'saturn', 'Polaris'].map((k): [string, DiffStats] => [k, report.bodies[k]!]),
      ['57 stars', report.stars57],
    ]
    const lines = rows.map(([k, s]) => `${k.padEnd(9)} GHA/SHA max ${s.maxGha.toFixed(4)}′ rms ${s.rmsGha.toFixed(4)}′  Dec max ${s.maxDec.toFixed(4)}′ rms ${s.rmsDec.toFixed(4)}′`)
    console.log(lines.join('\n'))
    expect(lines.length).toBe(9)
  })
})
