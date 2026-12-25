import { Body, Illumination, Observer, SearchAltitude, SearchMoonQuarter, SearchRiseSet } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'

import { bodyPosition, computeHcZn, correctAltitude, latitudeByPolaris, norm180, noonSight, reduceSight, bestThree, moonPhase, skyAt, sunMoonDay } from './index'

const PLACES = [
  { lat: 0, lon: 0 },
  { lat: 14.5, lon: 120.9 },
  { lat: 35, lon: -140 },
  { lat: -33.9, lon: 18.4 },
  { lat: 52, lon: 4 },
  { lat: -45, lon: 170 },
]
const DAYS = ['2026-01-05', '2026-03-20', '2026-06-21', '2026-09-08', '2026-12-25', '2027-02-14']

describe('rising, setting and twilight against astronomy-engine’s own search', () => {
  it('agree within 20 seconds (Moon 40)', () => {
    let checked = 0
    for (const at of PLACES)
      for (const day of DAYS) {
        const from = new Date(`${day}T00:00:00Z`)
        const obs = new Observer(at.lat, at.lon, 0)
        const d = sunMoonDay(from, at)
        const near = (mine: Date | undefined, theirs: { date: Date } | null, limit: number) => {
          if (!theirs || theirs.date.getTime() >= from.getTime() + 86_400_000 - 60_000) return
          expect(mine, `${day} ${at.lat}`).toBeDefined()
          expect(Math.abs(mine!.getTime() - theirs.date.getTime()) / 1000).toBeLessThan(limit)
          checked++
        }
        const sun = (id: string) => d.sun.find((e) => e.id === id)?.utc
        const moon = (id: string) => d.moon.find((e) => e.id === id)?.utc
        near(sun('sunrise'), SearchRiseSet(Body.Sun, obs, 1, from, 1), 20)
        near(sun('sunset'), SearchRiseSet(Body.Sun, obs, -1, from, 1), 20)
        near(sun('civilDawn'), SearchAltitude(Body.Sun, obs, 1, from, 1, -6), 20)
        near(sun('civilDusk'), SearchAltitude(Body.Sun, obs, -1, from, 1, -6), 20)
        near(sun('nauticalDawn'), SearchAltitude(Body.Sun, obs, 1, from, 1, -12), 20)
        near(sun('nauticalDusk'), SearchAltitude(Body.Sun, obs, -1, from, 1, -12), 20)
        near(moon('moonrise'), SearchRiseSet(Body.Moon, obs, 1, from, 1), 40)
        near(moon('moonset'), SearchRiseSet(Body.Moon, obs, -1, from, 1), 40)
      }
    expect(checked).toBeGreaterThan(250)
  }, 60_000)

  it('high latitudes: the Sun stays up in June and down in December, and still has a noon', () => {
    const at = { lat: 72, lon: 20 }
    const june = sunMoonDay(new Date('2026-06-21T00:00:00Z'), at)
    expect(june.sunState).toBe('alwaysAbove')
    expect(june.daylightMinutes).toBe(1440)
    const dec = sunMoonDay(new Date('2026-12-21T00:00:00Z'), at)
    expect(dec.sunState).toBe('alwaysBelow')
    expect(dec.sun.map((e) => e.id)).toContain('noon')
    expect(dec.sun.map((e) => e.id)).toContain('civilDawn')
  })

  it('finds a night shorter than the sampling step', () => {
    // Step the latitude up to the edge of the midnight sun: rise and set always come in pairs.
    const nights: number[] = []
    for (let lat = 65; lat < 66.2; lat += 0.01) {
      const d = sunMoonDay(new Date('2026-06-20T12:00:00Z'), { lat, lon: 0 })
      const n = d.sun.filter((e) => e.id === 'sunrise' || e.id === 'sunset').length
      expect(n % 2).toBe(0)
      if (n) nights.push(1440 - d.daylightMinutes)
    }
    expect(Math.min(...nights)).toBeLessThan(20)
    expect(Math.min(...nights)).toBeGreaterThan(0)
  }, 60_000)

  it('the height of eye makes sunrise earlier', () => {
    const from = new Date('2026-03-20T00:00:00Z')
    const t = (h?: number) => sunMoonDay(from, { lat: 0, lon: 0 }, h ? { heightOfEyeM: h } : {}).sun.find((e) => e.id === 'sunrise')!.utc.getTime()
    // Dip at 25 m is 8.8′; at the equator the Sun climbs 15′ a minute.
    expect((t() - t(25)) / 1000).toBeCloseTo(35.2, 0)
  })
})

describe('Moon phase', () => {
  it('next quarter within 3 minutes and lit part within 0.5 % of astronomy-engine', () => {
    for (let i = 0; i < 24; i++) {
      const utc = new Date(Date.UTC(2026, 0, 3 + i * 13, 7))
      const p = moonPhase(utc)
      const q = SearchMoonQuarter(utc)
      expect(p.next.id).toBe(['new', 'firstQuarter', 'full', 'lastQuarter'][q.quarter])
      expect(Math.abs(p.next.utc.getTime() - q.time.date.getTime()) / 60_000).toBeLessThan(3)
      expect(p.illuminated).toBeCloseTo(Illumination(Body.Moon, utc).phase_fraction, 2)
    }
  })
})

describe('noon sight', () => {
  const cases = [
    { utc: '2026-06-21T10:00:00Z', dr: { lat: 40, lon: -20 }, course: 250, speed: 15 },
    { utc: '2026-12-10T04:00:00Z', dr: { lat: 14, lon: 118 }, course: 20, speed: 12 },
    { utc: '2026-02-01T01:30:00Z', dr: { lat: -34.5, lon: 152 }, course: 180, speed: 18 },
    { utc: '2026-05-10T12:00:00Z', dr: { lat: 5, lon: 1 }, course: 90, speed: 0 },
  ]
  it.each(cases)('$utc: the Sun is on the moving meridian, and the expected sextant altitude gives the DR latitude back', (c) => {
    const base = { utc: new Date(c.utc), dr: c.dr, course: c.course, speed: c.speed, limb: 'lower' as const, heightOfEyeM: 18, indexErrorMin: 1.5 }
    const f = noonSight(base)
    // Noon is given to the whole second: within half a second of the meridian, 0.0021° of hour angle.
    expect(Math.abs(norm180(bodyPosition('sun', f.utc).gha + f.drAtNoon.lon))).toBeLessThan(0.0022)
    const r = noonSight({ ...base, hs: f.expectedHs })
    expect(r.lat).toBeCloseTo(f.drAtNoon.lat, 5)
    expect(r.latDifferenceMin).toBeCloseTo(0, 3)
    // The general sight reduction agrees: no intercept.
    const s = reduceSight({ body: 'sun', utc: f.utc, dr: f.drAtNoon, sextant: { hs: f.expectedHs, heightOfEyeM: 18, indexErrorMin: 1.5, limb: 'lower' } })
    expect(s.interceptNm).toBeCloseTo(0, 2)
  })
  it('is the nearest noon, before or after', () => {
    const at = (h: string) => noonSight({ utc: new Date(`2026-04-10T${h}:00:00Z`), dr: { lat: 30, lon: 0 }, limb: 'lower', heightOfEyeM: 0 }).utc.toISOString().slice(0, 13)
    expect(at('08')).toBe('2026-04-10T12')
    expect(at('15')).toBe('2026-04-10T12')
  })
  it('says so when the Sun does not rise', () => {
    expect(() => noonSight({ utc: new Date('2026-12-21T12:00:00Z'), dr: { lat: 80, lon: 0 }, limb: 'lower', heightOfEyeM: 0 })).toThrow(/does not rise/)
  })
})

describe('Polaris', () => {
  it.each([10, 25, 48])('a simulated altitude at %d° N gives the latitude back', (lat) => {
    const utc = new Date('2026-03-03T20:00:00Z')
    const p = bodyPosition('star:Polaris', utc)
    const { hc } = computeHcZn(lat, p.dec, p.gha - 30)
    expect(latitudeByPolaris({ ho: hc, utc, lon: -30 }).lat).toBeCloseTo(lat, 7)
  })
})

describe('star finder', () => {
  const utc = new Date('2026-01-15T20:20:00Z')
  const at = { lat: 25.15, lon: -30.2 }
  it('a star’s listed altitude, corrected, is its calculated altitude', () => {
    const sky = skyAt(utc, at)
    expect(sky.length).toBeGreaterThan(20)
    for (const b of sky) {
      if (b.altitude < 10 || b.body === 'sun' || b.body === 'moon') continue
      const p = bodyPosition(b.body, utc)
      const kind = b.body.startsWith('star:') ? ('star' as const) : ('planet' as const)
      const ho = correctAltitude({ hs: b.altitude, heightOfEyeM: 0, body: kind, ...(p.hpMin === undefined ? {} : { hpMin: p.hpMin }) }).ho
      expect(Math.abs(ho - computeHcZn(at.lat, p.dec, p.gha + at.lon).hc) * 60).toBeLessThan(0.1)
    }
  })
  it('the three are well placed', () => {
    const three = bestThree(skyAt(utc, at))
    expect(three).toHaveLength(3)
    for (const b of three) expect(b.altitude).toBeGreaterThanOrEqual(15)
    expect(bestThree([])).toEqual([])
  })
})
