/**
 * TEST-ONLY: the app vs the JPL DE421 reference fixture (see make-de421-reference.py).
 * Differences in arc-minutes: RA (equivalent to GHA), Dec; stars on the sky (RA × cos Dec).
 */
import { bodyPosition, ghaAries, starId, type BodyId, type StarName } from '../almanac'
import { haDiffMin } from './compare'
import reference from './de421-reference.json'

interface Row {
  utc: string
  gast: number
  bodies: Record<string, [number, number, number]>
  stars?: Record<string, [number, number]>
}

export interface De421Summary {
  instants: number
  starSamples: number
  rows: { label: string; maxRa: number; rmsRa: number; maxDec: number; rmsDec: number }[]
}

const LABELS: Record<string, string> = { sun: 'Sun', moon: 'Moon', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn' }

function maxRms(values: number[]): [number, number] {
  return [Math.max(...values.map(Math.abs)), Math.sqrt(values.reduce((s, v) => s + v * v, 0) / values.length)]
}

export function de421Summary(): De421Summary {
  const rows = [...(reference.grid as unknown as Row[]), ...(reference.table as unknown as Row[])]
  const gast: number[] = []
  const bodies: Record<string, { ra: number[]; dec: number[] }> = {}
  const starSky: number[] = []
  const starDec: number[] = []
  for (const row of rows) {
    const utc = new Date(row.utc)
    gast.push(haDiffMin(ghaAries(utc), row.gast))
    for (const [name, [ra, dec]] of Object.entries(row.bodies)) {
      const p = bodyPosition(name as BodyId, utc)
      const d = (bodies[name] ??= { ra: [], dec: [] })
      d.ra.push(haDiffMin(p.ra, ra))
      d.dec.push((p.dec - dec) * 60)
    }
    for (const [name, [ra, dec]] of Object.entries(row.stars ?? {})) {
      const p = bodyPosition(starId(name as StarName), utc)
      starSky.push(haDiffMin(p.ra, ra) * Math.cos((dec * Math.PI) / 180))
      starDec.push((p.dec - dec) * 60)
    }
  }
  const out: De421Summary['rows'] = []
  const [gm, gr] = maxRms(gast)
  out.push({ label: 'GHA Aries (GAST)', maxRa: gm, rmsRa: gr, maxDec: Number.NaN, rmsDec: Number.NaN })
  for (const [k, d] of Object.entries(bodies)) {
    const [a, b] = maxRms(d.ra)
    const [c, e] = maxRms(d.dec)
    out.push({ label: LABELS[k] ?? k, maxRa: a, rmsRa: b, maxDec: c, rmsDec: e })
  }
  const [sa, sb] = maxRms(starSky)
  const [sc, sd] = maxRms(starDec)
  out.push({ label: '58 stars (RA on the sky)', maxRa: sa, rmsRa: sb, maxDec: sc, rmsDec: sd })
  return { instants: rows.length, starSamples: starSky.length, rows: out }
}
