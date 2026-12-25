import { describe, expect, it } from 'vitest'

import { solveCpa, vec, bearingOf } from './cpa'
import { alongGreatCircle, greatCircle, rhumbLine, solvePassage } from './passage'
import { squatM, underKeel } from './squat'
import { cosineHeight, solveTide } from './tide'

describe('CPA from two plots', () => {
  it('steady bearing, closing: collision; the contact course follows', () => {
    // Own ship north at 12 kn; contact crosses from starboard at 12 kn on 270: bearing 045 steady.
    const r = solveCpa({ own: { course: 0, speed: 12 }, first: { range: Math.SQRT2 * 6, bearing: 45 }, second: { range: Math.SQRT2 * 4.8, bearing: 45 }, interval: 6 })
    expect(r.now.range).toBeCloseTo(0, 6)
    expect(r.now.minutes).toBeCloseTo(24, 6)
    expect(r.target.course).toBeCloseTo(270, 6)
    expect(r.target.speed).toBeCloseTo(12, 6)
    expect(r.aspect).toBeCloseTo(-45, 6)
  })
  it('a plot made from known tracks gives the tracks back, and the closest range of a step-by-step run', () => {
    let seed = 7
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let k = 0; k < 200; k++) {
      const own = { course: rnd() * 360, speed: 5 + rnd() * 15 }
      const her = { course: rnd() * 360, speed: 5 + rnd() * 15 }
      const start = vec(rnd() * 360, 4 + rnd() * 8)
      const rel = (t: number, o = own) => {
        const [a, b] = [vec(her.course, (her.speed * t) / 60), vec(o.course, (o.speed * t) / 60)]
        return { x: start.x + a.x - b.x, y: start.y + a.y - b.y }
      }
      const plot = (p: { x: number; y: number }) => ({ range: Math.hypot(p.x, p.y), bearing: bearingOf(p) })
      const trial = { course: own.course + 60, speed: own.speed, after: 5 }
      const r = solveCpa({ own, first: plot(rel(0)), second: plot(rel(6)), interval: 6, trial })
      expect(r.target.speed).toBeCloseTo(her.speed, 5)
      expect(Math.cos(((r.target.course - her.course) * Math.PI) / 180)).toBeCloseTo(1, 8)
      if (r.now.minutes === null || r.now.minutes < 0 || r.now.minutes > 200) continue
      let min = Infinity
      for (let t = 6; t < 210; t += 0.01) min = Math.min(min, Math.hypot(rel(t).x, rel(t).y))
      expect(r.now.range).toBeCloseTo(min, 2)
      // Trial: walk both ships, the own ship altering at minute 6 + 5.
      const at = rel(11)
      const step = (t: number) => {
        const [a, b] = [vec(her.course, (her.speed * t) / 60), vec(trial.course, (trial.speed * t) / 60)]
        return Math.hypot(at.x + a.x - b.x, at.y + a.y - b.y)
      }
      if (r.trial!.minutes! > 5) {
        let best = Infinity
        for (let t = 0; t < r.trial!.minutes! + 5; t += 0.01) best = Math.min(best, step(t))
        expect(r.trial!.range).toBeCloseTo(best, 2)
      }
    }
  })
  it('same course and speed: the range stays, no TCPA', () => {
    const r = solveCpa({ own: { course: 90, speed: 10 }, first: { range: 3, bearing: 20 }, second: { range: 3, bearing: 20 }, interval: 6 })
    expect(r.now.minutes).toBeNull()
    expect(r.now.range).toBeCloseTo(3)
    expect(r.target.speed).toBeCloseTo(10)
  })
  it('refuses plots at the same time', () => {
    expect(() => solveCpa({ own: { course: 0, speed: 1 }, first: { range: 1, bearing: 0 }, second: { range: 1, bearing: 0 }, interval: 0 })).toThrow()
  })
})

describe('squat and under-keel clearance', () => {
  it.each([
    [0.8, 10, 'open', 0.8],
    [0.8, 10, 'confined', 1.6],
    [0.7, 12, 'open', 1.008],
  ] as const)('Cb %d at %d kn, %s water: %d m', (cb, v, water, squat) => expect(squatM(cb, v, water)).toBeCloseTo(squat, 9))
  it('adds up, and the fastest speed just keeps the minimum', () => {
    const base = { depth: 11, tide: 2.5, draught: 11.5, cb: 0.82, speed: 10, water: 'open' as const, allowance: 0.2, minimum: 1 }
    const r = underKeel(base)
    expect(r.staticUkc).toBeCloseTo(2)
    expect(r.ukc).toBeCloseTo(0.98)
    expect(r.verdict).toBe('below')
    expect(r.end).toBe('bow')
    expect(underKeel({ ...base, speed: r.maxSpeed! }).ukc).toBeCloseTo(1, 9)
    expect(underKeel({ ...base, depth: 9 }).verdict).toBe('aground')
    expect(underKeel({ ...base, depth: 10 }).maxSpeed).toBe(0)
  })
})

describe('tide', () => {
  const lw = { minutes: 3 * 60 + 16, height: 0.4 }
  const hw = { minutes: 9 * 60 + 41, height: 3.3 }
  it('is the tide itself at the ends and the mean half way', () => {
    expect(solveTide({ first: lw, second: hw, at: lw.minutes }).at!.cosine).toBeCloseTo(0.4)
    expect(solveTide({ first: lw, second: hw, at: hw.minutes }).at!.cosine).toBeCloseTo(3.3)
    expect(solveTide({ first: lw, second: hw, at: (lw.minutes + hw.minutes) / 2 }).at!.cosine).toBeCloseTo(1.85)
  })
  it('the LINZ almanac formula, h = h1 + (h2 − h1)(cos A + 1) ÷ 2 with A = π((t − t1) ÷ (t2 − t1) + 1), for 07:00', () => {
    const a = Math.PI * ((420 - lw.minutes) / (hw.minutes - lw.minutes) + 1)
    expect(cosineHeight(lw, hw, 420)).toBeCloseTo(0.4 + (2.9 * (Math.cos(a) + 1)) / 2, 10)
  })
  it('rule of twelfths: 0.9 m low, 5.7 m high, 0.4 m a twelfth', () => {
    const r = (h: number) => solveTide({ first: { minutes: 0, height: 0.9 }, second: { minutes: 360, height: 5.7 }, at: h * 60 }).at!.twelfths
    expect([1, 2, 3, 4, 5].map((h) => Number(r(h).toFixed(2)))).toEqual([1.3, 2.1, 3.3, 4.5, 5.3])
  })
  it('over midnight, falling, and the time of a height gives the height back', () => {
    const r = solveTide({ first: { minutes: 1320, height: 4 }, second: { minutes: 250, height: 1 }, at: 60, height: 2 })
    expect(r.rising).toBe(false)
    expect(r.duration).toBe(370)
    expect(r.at!.cosine).toBeCloseTo(cosineHeight(r.first, r.second, 1500))
    expect(cosineHeight(r.first, r.second, r.reached!)).toBeCloseTo(2)
    expect(solveTide({ first: lw, second: hw, height: 5 }).reached).toBeNull()
    expect(() => solveTide({ first: lw, second: hw, at: 700 })).toThrow()
  })
})

describe('great circle and rhumb line', () => {
  it('known cases: a quarter of the equator, up a meridian, along a parallel', () => {
    expect(greatCircle({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toMatchObject({ distance: 5400, course: 90 })
    expect(greatCircle({ lat: 10, lon: 20 }, { lat: 40, lon: 20 }).distance).toBeCloseTo(1800)
    const r = rhumbLine({ lat: 60, lon: 170 }, { lat: 60, lon: -170 })
    expect(r.distance).toBeCloseTo(600)
    expect(r.course).toBeCloseTo(90)
  })
  it('Farallon Island to Tokyo Bay, against vectors worked out another way', () => {
    const [a, b] = [{ lat: 37 + 42 / 60, lon: -(123 + 4 / 60) }, { lat: 34 + 50 / 60, lon: 139 + 53 / 60 }]
    const rad = Math.PI / 180
    const v = (p: typeof a) => [Math.cos(p.lat * rad) * Math.cos(p.lon * rad), Math.cos(p.lat * rad) * Math.sin(p.lon * rad), Math.sin(p.lat * rad)] as const
    const [va, vb] = [v(a), v(b)]
    const dot = va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]
    const r = solvePassage({ from: a, to: b, legMiles: 500 })
    expect(r.gc.distance).toBeCloseTo((Math.acos(dot) / rad) * 60, 6)
    const normal = [va[1] * vb[2] - va[2] * vb[1], va[2] * vb[0] - va[0] * vb[2], va[0] * vb[1] - va[1] * vb[0]] as const
    const len = Math.hypot(...normal)
    expect(r.vertex.lat).toBeCloseTo(90 - Math.acos(Math.hypot(normal[0], normal[1]) / len) / rad, 6)
    expect(r.vertex.onTrack).toBe(true)
    expect(r.saving).toBeGreaterThan(200)
    // West over the date line.
    expect(r.gc.initial).toBeGreaterThan(270)
    expect(r.waypoints.at(-1)).toMatchObject({ lat: b.lat, course: null })
    expect(r.sailed).toBeGreaterThanOrEqual(r.gc.distance)
    expect(r.sailed).toBeLessThan(r.rhumb.distance)
  })
  it('for random pairs: the great circle is never longer, ends where it should, and the vertex is its highest point', () => {
    let seed = 11
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let k = 0; k < 300; k++) {
      const p = () => ({ lat: rnd() * 150 - 75, lon: rnd() * 360 - 180 })
      const [from, to] = [p(), p()]
      const r = solvePassage({ from, to, legMiles: 300 })
      expect(r.saving).toBeGreaterThan(-1e-6)
      const end = alongGreatCircle(from, r.gc.initial, r.gc.distance)
      expect(end.lat).toBeCloseTo(to.lat, 6)
      let top = 0
      for (let i = 0; i <= 400; i++) top = Math.max(top, Math.abs(alongGreatCircle(from, r.gc.initial, (r.gc.distance * i) / 400).lat))
      expect(Math.abs(r.highest.lat)).toBeGreaterThanOrEqual(top - 1e-6)
      // When the vertex of the chosen half lies on the track, the course there is due east or west.
      if (r.vertex.onTrack) {
        const toV = greatCircle({ lat: r.vertex.lat, lon: r.vertex.lon }, to)
        if (toV.distance > 60 && Math.abs(r.vertex.lat) < 89) expect(Math.abs(Math.cos((toV.course * Math.PI) / 180))).toBeLessThan(1e-4)
      }
    }
  })
})
