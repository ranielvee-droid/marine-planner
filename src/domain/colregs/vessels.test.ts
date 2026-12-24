import { describe, expect, it } from 'vitest'

import { ARCS, HULLS, VESSELS, VESSEL_TYPES, arcDegrees, isLit, lightSignature, litLights, norm180, project, seenFrom, shapeSignature, variantOf } from './vessels'

const colours = (type: (typeof VESSEL_TYPES)[number], id: string, aspect: number): string[] =>
  litLights(variantOf(type, id).lights, aspect)
    .filter((l) => l.name !== 'deck')
    .map((l) => l.colour)
    .sort()

describe('arcs of the lights (Rule 21)', () => {
  it('have the degrees of the Rule', () => {
    expect(Object.fromEntries(Object.keys(ARCS).map((k) => [k, arcDegrees(k as keyof typeof ARCS)]))).toEqual({ masthead: 225, port: 112.5, starboard: 112.5, stern: 135, towing: 135, allround: 360 })
  })
  it('masthead light and sternlight share the horizon without a gap', () => {
    for (let a = -180; a < 180; a += 0.5) expect(isLit('masthead', a) || isLit('stern', a)).toBe(true)
    expect([0, 60, -112, 112.5].every((a) => isLit('masthead', a) )).toBe(true)
    expect([113, 180, -113].some((a) => isLit('masthead', a))).toBe(false)
    expect([112, 0, -112].some((a) => isLit('stern', a))).toBe(false)
  })
  it('both sidelights show only right ahead', () => {
    expect([isLit('port', 0), isLit('starboard', 0)]).toEqual([true, true])
    expect([isLit('port', 2), isLit('starboard', 2)]).toEqual([false, true])
    expect([isLit('port', -2), isLit('starboard', -2)]).toEqual([true, false])
    expect([isLit('port', 90), isLit('starboard', -90), isLit('port', 180)]).toEqual([false, false, false])
  })
})

describe('where a point is seen', () => {
  it('from her starboard beam the bow is on the right', () => {
    expect(project({ f: 10, s: 0, u: 0 }, 90).x).toBeCloseTo(10)
    expect(project({ f: 10, s: 0, u: 0 }, -90).x).toBeCloseTo(-10)
  })
  it('from right ahead her green light is on the left and her red one on the right', () => {
    expect(project(HULLS.cargo.side, 0).x).toBeLessThan(0)
    expect(project({ ...HULLS.cargo.side, s: -HULLS.cargo.side.s }, 0).x).toBeGreaterThan(0)
  })
  it('names the side', () => {
    expect([0, 45, 90, 140, 180, -140, -90, -45].map(seenFrom)).toEqual(['ahead', 'starboardBow', 'starboardBeam', 'starboardQuarter', 'astern', 'portQuarter', 'portBeam', 'portBow'])
    expect(norm180(270)).toBe(-90)
  })
})

describe('what each vessel shows', () => {
  it('a power-driven vessel of 50 m or more', () => {
    expect(colours('power', 'long', 0)).toEqual(['green', 'red', 'white', 'white'])
    expect(colours('power', 'long', 60)).toEqual(['green', 'white', 'white'])
    expect(colours('power', 'long', -60)).toEqual(['red', 'white', 'white'])
    expect(colours('power', 'long', 180)).toEqual(['white'])
    const [fore, aft] = [HULLS.cargo.fore, HULLS.cargo.aft!]
    expect(aft.u).toBeGreaterThan(fore.u)
    expect(aft.f).toBeLessThan(fore.f)
  })
  it('a sailing vessel shows no masthead light', () => {
    for (const v of VESSELS.sail.variants) expect(v.lights.some((l) => l.arc === 'masthead')).toBe(false)
    expect(colours('sail', 'side', -30)).toEqual(['red'])
    expect(colours('sail', 'redGreen', 180)).toEqual(['green', 'red', 'white'])
    expect(colours('sail', 'tricolour', 180)).toEqual(['white'])
    expect(shapeSignature(variantOf('motorsail', null).shapes)).toBe('cone-down')
  })
  it('fishing vessels: the top light tells the kind, and sidelights mean way through the water', () => {
    const order = (type: 'trawl' | 'fish' | 'pilot') => [...variantOf(type, null).lights].filter((l) => l.arc === 'allround').sort((a, b) => b.u - a.u).map((l) => l.colour)
    expect(order('trawl')).toEqual(['green', 'white'])
    expect(order('fish')).toEqual(['red', 'white'])
    expect(order('pilot')).toEqual(['white', 'red'])
    expect(colours('trawl', 'stopped', 40)).toEqual(['green', 'white'])
    expect(colours('fish', 'making', 40)).toEqual(['green', 'red', 'white'])
    expect(shapeSignature(variantOf('fish', 'gear').shapes)).toBe('cone-down,cone-up,cone-up')
  })
  it('not under command: two red lights, no masthead light even when making way', () => {
    expect(colours('nuc', 'stopped', 10)).toEqual(['red', 'red'])
    expect(variantOf('nuc', 'making').lights.some((l) => l.arc === 'masthead')).toBe(false)
    expect(shapeSignature(variantOf('nuc', 'making').shapes)).toBe('ball,ball')
  })
  it('restricted in her ability to manoeuvre: red, white, red and ball, diamond, ball', () => {
    expect([...variantOf('ram', 'stopped').lights].sort((a, b) => b.u - a.u).map((l) => l.colour)).toEqual(['red', 'white', 'red'])
    expect(variantOf('ram', 'making').lights.some((l) => l.arc === 'masthead')).toBe(true)
    expect(shapeSignature(variantOf('ram', 'stopped').shapes)).toBe('ball,diamond,ball')
  })
  it('dredging: two red on the foul side, two green on the clear side', () => {
    const { lights, shapes } = variantOf('dredge', 'stopped')
    expect(lights.filter((l) => l.s < 0).map((l) => l.colour)).toEqual(['red', 'red'])
    expect(lights.filter((l) => l.s > 0).map((l) => l.colour)).toEqual(['green', 'green'])
    expect(shapes.filter((l) => l.s < 0).map((l) => l.shape)).toEqual(['ball', 'ball'])
    expect(shapes.filter((l) => l.s > 0).map((l) => l.shape)).toEqual(['diamond', 'diamond'])
  })
  it('constrained by her draught: three red lights and a cylinder, besides the lights of a power-driven vessel', () => {
    expect(colours('cbd', 'one', 60)).toEqual(['green', 'red', 'red', 'red', 'white', 'white'])
    expect(shapeSignature(variantOf('cbd', null).shapes)).toBe('cylinder')
  })
  it('towing: two masthead lights, three over 200 m, and yellow above the sternlight', () => {
    const masts = (id: string) => variantOf('tow', id).lights.filter((l) => l.arc === 'masthead').length
    expect([masts('short'), masts('long')]).toEqual([2, 3])
    const aft = litLights(variantOf('tow', 'short').lights, 180).sort((a, b) => b.u - a.u)
    expect(aft.map((l) => l.colour)).toEqual(['yellow', 'white'])
    expect(shapeSignature(variantOf('tow', 'long').shapes)).toBe('diamond')
    expect(variantOf('push', null).lights.some((l) => l.arc === 'towing')).toBe(false)
  })
  it('at anchor and aground: white all-round lights, the after one lower, and two red ones if aground', () => {
    const [fore, aft] = variantOf('anchor', 'from50').lights
    expect(fore!.u).toBeGreaterThan(aft!.u)
    expect(colours('anchor', 'under50', 77)).toEqual(['white'])
    expect(colours('aground', 'from50', 77)).toEqual(['red', 'red', 'white', 'white'])
    expect(shapeSignature(variantOf('aground', null).shapes)).toBe('ball,ball,ball')
    expect(shapeSignature(variantOf('anchor', null).shapes)).toBe('ball')
    for (const type of ['anchor', 'aground'] as const) for (const v of VESSELS[type].variants) expect(v.way || v.lights.some((l) => l.arc !== 'allround')).toBe(false)
  })
  it('mine clearance: three green lights and three balls, one at the top and one at each side', () => {
    const { lights, shapes } = variantOf('mine', null)
    expect(lights.filter((l) => l.arc === 'allround').map((l) => l.colour)).toEqual(['green', 'green', 'green'])
    expect(shapes.map((s) => Math.sign(s.s)).sort()).toEqual([-1, 0, 1])
  })
  it('every ship that makes way shows sidelights and a sternlight, every other one none (small craft aside)', () => {
    for (const type of VESSEL_TYPES) {
      for (const v of VESSELS[type].variants) {
        const arcs = new Set(v.lights.map((l) => l.arc))
        expect([arcs.has('port'), arcs.has('starboard')], `${type} ${v.id}`).toEqual([v.way, v.way])
        if (v.id !== 'under12') expect(arcs.has('stern'), `${type} ${v.id}`).toBe(v.way)
      }
    }
  })
  it('no light or shape hangs below the deck or outside the ship', () => {
    for (const type of VESSEL_TYPES) {
      for (const v of VESSELS[type].variants) {
        const h = HULLS[v.hull]
        for (const p of [...v.lights, ...v.shapes]) {
          expect(p.u, `${type} ${v.id}`).toBeGreaterThan(h.deck - 0.1)
          expect(Math.abs(p.f), `${type} ${v.id}`).toBeLessThanOrEqual(h.length / 2)
          expect(Math.abs(p.s), `${type} ${v.id}`).toBeLessThanOrEqual(h.beam / 2)
        }
      }
    }
  })
})

describe('what can be told apart', () => {
  const sign = (type: (typeof VESSEL_TYPES)[number], id: string, aspect: number): string => {
    const v = variantOf(type, id)
    return lightSignature(v.lights, aspect, HULLS[v.hull])
  }
  it('from astern many vessels look the same', () => {
    expect(sign('power', 'long', 180)).toBe(sign('sail', 'side', 180))
  })
  it('two lights in one vertical line differ from two on separate masts', () => {
    expect(sign('power', 'long', -60)).not.toBe(sign('tow', 'short', -60))
    expect(sign('power', 'long', 0)).toBe(sign('tow', 'short', 0))
  })
})
