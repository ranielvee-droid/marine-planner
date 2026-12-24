import { describe, expect, it } from 'vitest'

import { COLLISION_MILES, MEETINGS, OVERTAKING_FROM, PRESETS, SAFE_MILES, type ShipState, approach, collisionCourse, fogAvoid, fogMeeting, fogSector, norm360, placeOther, runEncounter, runFog, sampleAt, shipsOf, situation } from './encounter'

const own = (speed = 12): ShipState => ({ x: 0, y: 0, course: 0, speed })
/** The other ship on a steady bearing. */
const steady = (bearing: number, speed: number, ownSpeed = 12, range = 4): ShipState => placeOther(own(ownSpeed), bearing, range, collisionCourse(own(ownSpeed), bearing, speed)!, speed)

describe('closest approach', () => {
  it('two ships that meet end to end', () => {
    // 24 knots together over 4 miles: 10 minutes.
    expect(approach(own(), { x: 0, y: 4, course: 180, speed: 12 })).toEqual({ cpa: expect.closeTo(0, 6), tcpa: expect.closeTo(10, 6), closing: true })
  })
  it('a parallel ship passes at her distance off', () => {
    const a = approach(own(), { x: 1.5, y: 4, course: 180, speed: 12 })
    expect(a.cpa).toBeCloseTo(1.5, 6)
    expect(a.tcpa).toBeCloseTo(10, 6)
  })
  it('a stopped ship abeam to starboard, worked by hand', () => {
    // 6 miles ahead and 2 to the side at 12 knots: abeam after 30 minutes, 2 miles off.
    const a = approach(own(), { x: 2, y: 6, course: 0, speed: 0 })
    expect(a.cpa).toBeCloseTo(2, 6)
    expect(a.tcpa).toBeCloseTo(30, 6)
  })
  it('same course and speed: the range never changes', () => {
    expect(approach(own(), { x: 1, y: 1, course: 0, speed: 12 })).toMatchObject({ closing: false, tcpa: 0 })
  })
  it('a collision course gives a closest approach of nothing', () => {
    for (const bearing of [-150, -100, -45, -5, 0, 20, 60, 90, 120, 175]) {
      const course = collisionCourse(own(10), bearing, 18)!
      expect(approach(own(10), placeOther(own(10), bearing, 4, course, 18)).cpa).toBeCloseTo(0, 6)
    }
    // A slower ship from abaft the beam can never reach us.
    expect(collisionCourse(own(15), 150, 10)).toBeNull()
  })
})

describe('which Rule applies', () => {
  it('head-on: both turn, and neither is the stand-on vessel', () => {
    expect(situation(own(), steady(0, 12))).toMatchObject({ kind: 'headOn', role: 'both', rule: 14, risk: true })
    expect(situation(own(), steady(3, 12))).toMatchObject({ kind: 'headOn', role: 'both' })
  })
  it('crossing: the ship with the other on her own starboard side gives way', () => {
    for (const b of [15, 45, 90, 110]) expect(situation(own(), steady(b, 16))).toMatchObject({ kind: 'crossing', role: 'giveWay', rule: 15 })
    for (const b of [-15, -45, -90, -110]) expect(situation(own(), steady(b, 16))).toMatchObject({ kind: 'crossing', role: 'standOn', rule: 15 })
  })
  it('overtaking: whoever comes up from more than 22.5° abaft the beam keeps clear', () => {
    expect(situation(own(16), placeOther(own(16), 4, 4, collisionCourse(own(16), 4, 7, true)!, 7))).toMatchObject({ kind: 'overtaking', role: 'giveWay', rule: 13 })
    expect(situation(own(9), steady(160, 20, 9))).toMatchObject({ kind: 'overtaken', role: 'standOn', rule: 13 })
    expect(situation(own(9), steady(-125, 20, 9))).toMatchObject({ kind: 'overtaken', role: 'standOn' })
  })
  it('the two ships always agree about it', () => {
    let checked = 0
    for (let bearing = -180; bearing < 180; bearing += 5) {
      for (const speed of [6, 10, 14, 20]) {
        for (const offset of [-8, 0, 8]) {
          const base = collisionCourse(own(), bearing, speed)
          if (base === null) continue
          const a = own()
          const b = placeOther(a, bearing, 4, base + offset, speed)
          const mine = situation(a, b)
          const hers = situation(b, a)
          expect(mine.risk).toBe(hers.risk)
          if (!mine.risk) continue
          checked++
          const pair = `${mine.role}/${hers.role}`
          expect(['giveWay/standOn', 'standOn/giveWay', 'both/both'], `${bearing} ${speed} ${offset}`).toContain(pair)
          expect(mine.rule).toBe(hers.rule)
        }
      }
    }
    expect(checked).toBeGreaterThan(300)
  })
  it('ships that pass port to port, but too close, meet head-on', () => {
    expect(situation(own(), { x: -0.4, y: 4, course: 180, speed: 12 })).toMatchObject({ kind: 'headOn', role: 'both', risk: true })
    // Starboard to starboard is the dangerous one: still both to starboard.
    expect(situation(own(), { x: 0.6, y: 4, course: 180, speed: 12 })).toMatchObject({ kind: 'headOn', role: 'both', risk: true })
  })
  it('no risk when she passes well clear or goes away', () => {
    expect(situation(own(), { x: 3, y: 4, course: 180, speed: 12 })).toMatchObject({ risk: false, role: 'none' })
    expect(situation(own(), { x: 0, y: 4, course: 0, speed: 20 })).toMatchObject({ risk: false, role: 'none' })
  })
})

describe('what a manoeuvre does', () => {
  it.each(PRESETS)('%s: by the Rules they pass clear, and nobody acting ends in a collision', (id) => {
    const { own: a, other: b } = shipsOf(MEETINGS[id])
    expect(situation(a, b).risk).toBe(true)
    const good = runEncounter(a, b, 'rules')
    expect(good.collision).toBe(false)
    expect(good.closest.range).toBeGreaterThan(0.75)
    const bad = runEncounter(a, b, 'nobody')
    expect(bad.collision).toBe(true)
    expect(bad.events.at(-1)!.kind).toBe('collision')
    const late = runEncounter(a, b, 'oneFails')
    expect(late.collision).toBe(false)
    expect(late.closest.range).toBeGreaterThan(0.35)
  })

  it('by the Rules, from any side and at any usual speed, nobody comes close', () => {
    for (let bearing = -180; bearing < 180; bearing += 15) {
      for (const speed of [8, 12, 18]) {
        const course = collisionCourse(own(), bearing, speed)
        if (course === null) continue
        const b = placeOther(own(), bearing, 5, course, speed)
        const run = runEncounter(own(), b, 'rules')
        expect(run.closest.range, `${bearing}° at ${speed} kn`).toBeGreaterThan(0.6)
        const turn = run.events.find((e) => e.kind === 'turn')!
        const { kind } = situation(own(), b)
        // Only an overtaking ship may choose her side.
        if (kind === 'crossing' || kind === 'headOn') expect(turn.side, `${bearing}°`).toBe('starboard')
      }
    }
  })

  it('a give-way vessel passes astern of the ship that crosses her bow', () => {
    const { own: a, other: b } = shipsOf(MEETINGS.crossingStarboard)
    const run = runEncounter(a, b, 'rules')
    const i = run.own.findIndex((s, k) => s.x >= run.other[k]!.x)
    expect(i).toBeGreaterThan(0)
    // When she cuts the other's line, the other ship is already past: she lies on the far side of our bow.
    const there = run.own[i]!
    const her = run.other[i]!
    const aspect = norm360(situation(there, her).aspect)
    expect(aspect).toBeGreaterThan(90)
    expect(aspect).toBeLessThan(270)
  })

  it('the stand-on vessel holds on, signals, and then turns to starboard for a ship on her port side', () => {
    const { own: a, other: b } = shipsOf(MEETINGS.crossingPort)
    const run = runEncounter(a, b, 'oneFails')
    expect(run.events.filter((e) => e.who === 'own').map((e) => e.kind)).toEqual(expect.arrayContaining(['holdOn', 'doubt', 'late']))
    expect(run.events.find((e) => e.kind === 'late')).toMatchObject({ who: 'own', side: 'starboard' })
    expect(run.events.map((e) => e.at)).toEqual([...run.events.map((e) => e.at)].sort((x, y) => x - y))
  })

  it('after the turn both are back on their first course', () => {
    const { own: a, other: b } = shipsOf(MEETINGS.headOn)
    const run = runEncounter(a, b, 'rules')
    expect(run.own.at(-1)!.course).toBeCloseTo(a.course, 0)
    expect(run.other.at(-1)!.course).toBeCloseTo(b.course, 0)
  })

  it('reads a moment between two samples', () => {
    const run = runEncounter(own(), steady(0, 12), 'nobody')
    expect(sampleAt(run.own, 5).y).toBeCloseTo(1, 6)
    expect(sampleAt(run.own, 0).y).toBe(0)
    expect(sampleAt(run.own, 999)).toEqual(run.own.at(-1))
    expect(run.closest.range).toBeLessThanOrEqual(COLLISION_MILES)
  })
})

describe('restricted visibility (Rule 19)', () => {
  it('divides the horizon at the beam', () => {
    expect([0, 60, -89, 89].map(fogSector)).toEqual(Array(4).fill('forward'))
    expect([90, 120, 170].map(fogSector)).toEqual(Array(3).fill('starboardAft'))
    expect([-90, -120, -170].map(fogSector)).toEqual(Array(3).fill('portAft'))
    expect([180, -178].map(fogSector)).toEqual(Array(2).fill('astern'))
  })
  it('names the turn to avoid', () => {
    expect([10, -10, 80, -80].map(fogAvoid)).toEqual(Array(4).fill('port'))
    expect([90, 150].map(fogAvoid)).toEqual(Array(2).fill('starboard'))
    expect([-90, -150].map(fogAvoid)).toEqual(Array(2).fill('port'))
    expect(fogAvoid(180)).toBeNull()
  })
  it('both act and pass clear, from every side', () => {
    for (let bearing = -180; bearing < 180; bearing += 15) {
      const { own: a, other: b } = shipsOf(fogMeeting(bearing))
      expect(situation(a, b).risk, `${bearing}°`).toBe(true)
      const run = runFog(a, b, 'rules')
      expect(run.closest.range, `${bearing}°`).toBeGreaterThan(SAFE_MILES * 0.7)
      const mine = run.events.find((e) => e.kind === 'turn' && e.who === 'own')!
      expect(mine.side).not.toBe(fogAvoid(bearing))
      expect(run.events.some((e) => e.kind === 'holdOn')).toBe(false)
      expect(runFog(a, b, 'nobody').collision, `${bearing}°`).toBe(true)
      expect(runFog(a, b, 'oneFails').closest.range, `${bearing}° alone`).toBeGreaterThan(0.45)
    }
  })
})

it('the limit between crossing and overtaking is 22.5° abaft the beam', () => {
  expect(OVERTAKING_FROM).toBe(90 + 22.5)
})
