// @vitest-environment node
/**
 * Third check against JPL's DE421 numerical ephemeris (apparent places computed with Skyfield,
 * stored in testing/de421-reference.json by testing/make-de421-reference.py). Unlike the
 * astronomia cross-check, this does not share the VSOP87 theory with the app, so it checks the
 * planetary theory itself.
 */
import { describe, expect, it } from 'vitest'

import { bodyPosition, ghaAries, starId, type BodyId, type StarName } from './almanac'
import { haDiffMin } from './testing/compare'
import reference from './testing/de421-reference.json'

interface Row {
  utc: string
  gast: number
  bodies: Record<string, [number, number, number]>
  stars?: Record<string, [number, number]>
}
const rows = [...(reference.grid as unknown as Row[]), ...(reference.table as unknown as Row[])]

function stats(values: number[]) {
  return { max: Math.max(...values.map(Math.abs)), rms: Math.sqrt(values.reduce((s, v) => s + v * v, 0) / values.length) }
}

const bodyDiffs: Record<string, { ra: number[]; dec: number[] }> = {}
const gastDiffs: number[] = []
const starSky: number[] = []
const starDec: number[] = []
for (const row of rows) {
  const utc = new Date(row.utc)
  gastDiffs.push(haDiffMin(ghaAries(utc), row.gast))
  for (const [name, [ra, dec]] of Object.entries(row.bodies)) {
    const p = bodyPosition(name as BodyId, utc)
    const d = (bodyDiffs[name] ??= { ra: [], dec: [] })
    d.ra.push(haDiffMin(p.ra, ra))
    d.dec.push((p.dec - dec) * 60)
  }
  for (const [name, [ra, dec]] of Object.entries(row.stars ?? {})) {
    const p = bodyPosition(starId(name as StarName), utc)
    starSky.push(haDiffMin(p.ra, ra) * Math.cos((dec * Math.PI) / 180))
    starDec.push((p.dec - dec) * 60)
  }
}

describe('almanac vs JPL DE421 (Skyfield)', () => {
  it('has the reference data', () => {
    expect(rows.length).toBe(173)
    expect(starSky.length).toBeGreaterThanOrEqual(58 * 15)
  })

  it('GHA Aries (GAST) within 0.02′', () => {
    expect(stats(gastDiffs).max).toBeLessThan(0.02)
  })

  it.each(['sun', 'venus', 'mars', 'jupiter', 'saturn'])('%s RA and Dec within 0.05′', (b) => {
    expect(stats(bodyDiffs[b]!.ra).max).toBeLessThan(0.05)
    expect(stats(bodyDiffs[b]!.dec).max).toBeLessThan(0.05)
  })

  it('Moon RA and Dec within 0.1′', () => {
    expect(stats(bodyDiffs.moon!.ra).max).toBeLessThan(0.1)
    expect(stats(bodyDiffs.moon!.dec).max).toBeLessThan(0.1)
  })

  it('stars within 0.02′ on the sky', () => {
    expect(stats(starSky).max).toBeLessThan(0.02)
    expect(stats(starDec).max).toBeLessThan(0.02)
  })

  it('prints the table', () => {
    const lines = [`GAST     max ${stats(gastDiffs).max.toFixed(4)}′ rms ${stats(gastDiffs).rms.toFixed(4)}′`]
    for (const [k, d] of Object.entries(bodyDiffs)) {
      const a = stats(d.ra)
      const b = stats(d.dec)
      lines.push(`${k.padEnd(8)} RA max ${a.max.toFixed(4)}′ rms ${a.rms.toFixed(4)}′  Dec max ${b.max.toFixed(4)}′ rms ${b.rms.toFixed(4)}′`)
    }
    lines.push(`stars    sky max ${stats(starSky).max.toFixed(4)}′  Dec max ${stats(starDec).max.toFixed(4)}′`)
    console.log(lines.join('\n'))
    expect(lines.length).toBe(8)
  })
})
