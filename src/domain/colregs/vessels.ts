/**
 * Lights and shapes (COLREGs Part C): what each kind of vessel shows, and which of her lights can be seen from where.
 * Pure data and geometry; the drawing is in `features/colregs`.
 *
 * A point on the ship is given in metres of a drawing model: `f` forward of midships, `s` to starboard, `u` above
 * the water. The models are drawn for teaching: masts are higher and lights further apart than on a ship.
 */
import type { DayShape, LightColour } from '../study'

/** Where a light can be seen from, as arcs of the horizon (Rule 21). */
export type LightArc = 'masthead' | 'port' | 'starboard' | 'stern' | 'towing' | 'allround'

/** From and to, clockwise from right ahead of the ship, in degrees (−180 to 180). */
export const ARCS: Record<LightArc, readonly [number, number]> = {
  masthead: [-112.5, 112.5],
  port: [-112.5, 0],
  starboard: [0, 112.5],
  stern: [112.5, 247.5],
  towing: [112.5, 247.5],
  allround: [-180, 180],
}

export const arcDegrees = (arc: LightArc): number => ARCS[arc][1] - ARCS[arc][0]

export type LightName = 'masthead' | 'aftMasthead' | 'port' | 'starboard' | 'stern' | 'towing' | 'allround' | 'anchor' | 'aftAnchor' | 'gear' | 'deck'

export interface ShipPoint {
  f: number
  s: number
  u: number
}

export interface ShipLight extends ShipPoint {
  name: LightName
  colour: LightColour
  arc: LightArc
}

export interface ShipShape extends ShipPoint {
  shape: DayShape
}

/** The drawn ships. */
export type HullId = 'cargo' | 'coaster' | 'boat' | 'yacht' | 'trawler' | 'tug' | 'pilot' | 'workship' | 'hunter'

export interface Hull {
  length: number
  beam: number
  /** Height of the main deck. */
  deck: number
  fore: ShipPoint
  /** The after mast, higher than the fore one; null where there is only one. */
  aft: ShipPoint | null
  side: ShipPoint
  stern: ShipPoint
}

export const HULLS: Record<HullId, Hull> = {
  cargo: { length: 100, beam: 17, deck: 8, fore: { f: 36, s: 0, u: 24 }, aft: { f: -31, s: 0, u: 35 }, side: { f: -28, s: 8.4, u: 17 }, stern: { f: -49, s: 0, u: 11 } },
  coaster: { length: 48, beam: 10, deck: 5.5, fore: { f: 13, s: 0, u: 20 }, aft: null, side: { f: -13, s: 4.8, u: 13 }, stern: { f: -23.5, s: 0, u: 8 } },
  workship: { length: 84, beam: 17, deck: 7, fore: { f: 26, s: 0, u: 36.5 }, aft: { f: 4, s: 0, u: 45 }, side: { f: 22, s: 8.4, u: 15 }, stern: { f: -41, s: 0, u: 9 } },
  hunter: { length: 60, beam: 11, deck: 6, fore: { f: 8, s: 0, u: 25 }, aft: null, side: { f: 10, s: 5.4, u: 12 }, stern: { f: -29.5, s: 0, u: 8 } },
  trawler: { length: 48, beam: 11, deck: 6, fore: { f: 7, s: 0, u: 25 }, aft: { f: -8, s: 0, u: 30 }, side: { f: 9, s: 5.2, u: 12 }, stern: { f: -23.5, s: 0, u: 8 } },
  tug: { length: 40, beam: 12, deck: 5, fore: { f: 3, s: 0, u: 25 }, aft: null, side: { f: 7, s: 5.8, u: 11 }, stern: { f: -19, s: 0, u: 7 } },
  pilot: { length: 22, beam: 6.4, deck: 3, fore: { f: 0, s: 0, u: 13 }, aft: null, side: { f: 3, s: 2.9, u: 6 }, stern: { f: -10.8, s: 0, u: 4 } },
  boat: { length: 20, beam: 6, deck: 3, fore: { f: 0, s: 0, u: 11.5 }, aft: null, side: { f: 2.4, s: 2.7, u: 5.6 }, stern: { f: -9.8, s: 0, u: 4 } },
  yacht: { length: 20, beam: 5.6, deck: 2.6, fore: { f: 1.5, s: 0, u: 26 }, aft: null, side: { f: 7.6, s: 1.5, u: 3.6 }, stern: { f: -9.6, s: 0, u: 3.4 } },
}

export const VESSEL_TYPES = ['power', 'sail', 'motorsail', 'trawl', 'fish', 'nuc', 'ram', 'dredge', 'mine', 'cbd', 'tow', 'push', 'pilot', 'anchor', 'aground'] as const
export type VesselType = (typeof VESSEL_TYPES)[number]

export interface VesselVariant {
  id: string
  hull: HullId
  /** She moves through the water, so the drawing gives her a bow wave. */
  way: boolean
  lights: readonly ShipLight[]
  shapes: readonly ShipShape[]
}

export interface Vessel {
  type: VesselType
  /** The rule card that explains her. */
  rule: number
  variants: readonly VesselVariant[]
}

const light = (name: LightName, colour: LightColour, arc: LightArc, at: ShipPoint): ShipLight => ({ name, colour, arc, f: at.f, s: at.s, u: at.u })

/** Sidelights and sternlight. */
function running(hull: HullId): ShipLight[] {
  const h = HULLS[hull]
  return [light('port', 'red', 'port', { ...h.side, s: -h.side.s }), light('starboard', 'green', 'starboard', h.side), light('stern', 'white', 'stern', h.stern)]
}

function mastheads(hull: HullId): ShipLight[] {
  const h = HULLS[hull]
  return [light('masthead', 'white', 'masthead', h.fore), ...(h.aft ? [light('aftMasthead', 'white', 'masthead', h.aft)] : [])]
}

const forwardMasthead = (hull: HullId): ShipLight => light('masthead', 'white', 'masthead', HULLS[hull].fore)

/** All-round lights one above the other, from the top down. */
const column = (colours: readonly LightColour[], top: ShipPoint, step: number): ShipLight[] => colours.map((colour, i) => light('allround', colour, 'allround', { ...top, u: top.u - i * step }))
const hoist = (shapes: readonly DayShape[], top: ShipPoint, step: number): ShipShape[] => shapes.map((shape, i) => ({ shape, ...top, u: top.u - i * step }))

const CARGO_FORE_BALL: ShipPoint = { f: 36, s: 0, u: 19 }
const cargoAnchor = [light('anchor', 'white', 'allround', { f: 45, s: 0, u: 21 }), light('aftAnchor', 'white', 'allround', { f: -47, s: 0, u: 11 })]
const cargoDeck = [-12, 2, 16, 30].map((f) => light('deck', 'yellow', 'allround', { f, s: 0, u: 9.6 }))
/** Two cones with their points together. */
const FISHING_SHAPES: readonly DayShape[] = ['cone-down', 'cone-up']

/** Upper all-round light of a column that hangs clear of the masthead lights. */
const CARGO_SIGNAL: ShipPoint = { f: -23, s: 0, u: 32 }
const WORK_SIGNAL: ShipPoint = { f: 14, s: 0, u: 31.4 }

const VESSEL_LIST: readonly Vessel[] = [
  {
    type: 'power',
    rule: 23,
    variants: [
      { id: 'long', hull: 'cargo', way: true, lights: [...mastheads('cargo'), ...running('cargo')], shapes: [] },
      { id: 'under50', hull: 'coaster', way: true, lights: [forwardMasthead('coaster'), ...running('coaster')], shapes: [] },
      { id: 'under12', hull: 'boat', way: true, lights: [light('allround', 'white', 'allround', HULLS.boat.fore), ...running('boat').slice(0, 2)], shapes: [] },
    ],
  },
  {
    type: 'sail',
    rule: 25,
    variants: [
      { id: 'side', hull: 'yacht', way: true, lights: running('yacht'), shapes: [] },
      { id: 'redGreen', hull: 'yacht', way: true, lights: [...running('yacht'), ...column(['red', 'green'], { ...HULLS.yacht.fore, u: 27 }, 3.2)], shapes: [] },
      {
        id: 'tricolour',
        hull: 'yacht',
        way: true,
        // One lantern with three sectors: the lights sit a hair apart, so each colour is drawn where it belongs.
        lights: [
          light('port', 'red', 'port', { ...HULLS.yacht.fore, s: -0.25, u: 27 }),
          light('starboard', 'green', 'starboard', { ...HULLS.yacht.fore, s: 0.25, u: 27 }),
          light('stern', 'white', 'stern', { ...HULLS.yacht.fore, u: 27 }),
        ],
        shapes: [],
      },
    ],
  },
  {
    type: 'motorsail',
    rule: 25,
    variants: [{ id: 'one', hull: 'yacht', way: true, lights: [light('masthead', 'white', 'masthead', { f: 1.9, s: 0, u: 17 }), ...running('yacht')], shapes: hoist(['cone-down'], { f: 6, s: 0, u: 13 }, 0) }],
  },
  {
    type: 'trawl',
    rule: 26,
    variants: [
      { id: 'making', hull: 'trawler', way: true, lights: [...column(['green', 'white'], HULLS.trawler.fore, 4), ...running('trawler')], shapes: hoist(FISHING_SHAPES, { ...HULLS.trawler.fore, u: 24 }, 3.6) },
      { id: 'stopped', hull: 'trawler', way: false, lights: column(['green', 'white'], HULLS.trawler.fore, 4), shapes: hoist(FISHING_SHAPES, { ...HULLS.trawler.fore, u: 24 }, 3.6) },
      { id: 'long', hull: 'trawler', way: true, lights: [light('aftMasthead', 'white', 'masthead', HULLS.trawler.aft!), ...column(['green', 'white'], HULLS.trawler.fore, 4), ...running('trawler')], shapes: hoist(FISHING_SHAPES, { ...HULLS.trawler.fore, u: 24 }, 3.6) },
    ],
  },
  {
    type: 'fish',
    rule: 26,
    variants: [
      { id: 'making', hull: 'trawler', way: true, lights: [...column(['red', 'white'], HULLS.trawler.fore, 4), ...running('trawler')], shapes: hoist(FISHING_SHAPES, { ...HULLS.trawler.fore, u: 24 }, 3.6) },
      { id: 'stopped', hull: 'trawler', way: false, lights: column(['red', 'white'], HULLS.trawler.fore, 4), shapes: hoist(FISHING_SHAPES, { ...HULLS.trawler.fore, u: 24 }, 3.6) },
      {
        id: 'gear',
        hull: 'trawler',
        way: false,
        lights: [...column(['red', 'white'], HULLS.trawler.fore, 4), light('gear', 'white', 'allround', { f: -13, s: 5, u: 14 })],
        shapes: [...hoist(FISHING_SHAPES, { ...HULLS.trawler.fore, u: 24 }, 3.6), { shape: 'cone-up', f: -13, s: 5, u: 14 }],
      },
    ],
  },
  {
    type: 'nuc',
    rule: 27,
    variants: [
      { id: 'making', hull: 'cargo', way: true, lights: [...column(['red', 'red'], CARGO_SIGNAL, 5), ...running('cargo')], shapes: hoist(['ball', 'ball'], CARGO_SIGNAL, 5) },
      { id: 'stopped', hull: 'cargo', way: false, lights: column(['red', 'red'], CARGO_SIGNAL, 5), shapes: hoist(['ball', 'ball'], CARGO_SIGNAL, 5) },
    ],
  },
  {
    type: 'ram',
    rule: 27,
    variants: [
      { id: 'making', hull: 'workship', way: true, lights: [...mastheads('workship'), ...column(['red', 'white', 'red'], WORK_SIGNAL, 4.4), ...running('workship')], shapes: hoist(['ball', 'diamond', 'ball'], WORK_SIGNAL, 4.6) },
      { id: 'stopped', hull: 'workship', way: false, lights: column(['red', 'white', 'red'], WORK_SIGNAL, 4.4), shapes: hoist(['ball', 'diamond', 'ball'], WORK_SIGNAL, 4.6) },
      {
        id: 'anchored',
        hull: 'workship',
        way: false,
        lights: [...column(['red', 'white', 'red'], WORK_SIGNAL, 4.4), light('anchor', 'white', 'allround', { f: 38, s: 0, u: 17 }), light('aftAnchor', 'white', 'allround', { f: -39, s: 0, u: 9 })],
        shapes: [...hoist(['ball', 'diamond', 'ball'], WORK_SIGNAL, 4.6), { shape: 'ball', f: 38, s: 0, u: 16 }],
      },
    ],
  },
  {
    type: 'dredge',
    rule: 27,
    variants: [
      {
        id: 'stopped',
        hull: 'workship',
        way: false,
        lights: [...column(['red', 'white', 'red'], WORK_SIGNAL, 4.4), ...column(['red', 'red'], { f: 14, s: -7.5, u: 24 }, 4.4), ...column(['green', 'green'], { f: 14, s: 7.5, u: 24 }, 4.4)],
        shapes: [...hoist(['ball', 'diamond', 'ball'], WORK_SIGNAL, 4.6), ...hoist(['ball', 'ball'], { f: 14, s: -7.5, u: 23 }, 4.6), ...hoist(['diamond', 'diamond'], { f: 14, s: 7.5, u: 23 }, 4.6)],
      },
      {
        id: 'making',
        hull: 'workship',
        way: true,
        lights: [...mastheads('workship'), ...column(['red', 'white', 'red'], WORK_SIGNAL, 4.4), ...column(['red', 'red'], { f: 14, s: -7.5, u: 24 }, 4.4), ...column(['green', 'green'], { f: 14, s: 7.5, u: 24 }, 4.4), ...running('workship')],
        shapes: [...hoist(['ball', 'diamond', 'ball'], WORK_SIGNAL, 4.6), ...hoist(['ball', 'ball'], { f: 14, s: -7.5, u: 23 }, 4.6), ...hoist(['diamond', 'diamond'], { f: 14, s: 7.5, u: 23 }, 4.6)],
      },
    ],
  },
  {
    type: 'mine',
    rule: 27,
    variants: [
      {
        id: 'making',
        hull: 'hunter',
        way: true,
        lights: [forwardMasthead('hunter'), light('allround', 'green', 'allround', { f: 8, s: 0, u: 21.5 }), light('allround', 'green', 'allround', { f: 8, s: -5.5, u: 18 }), light('allround', 'green', 'allround', { f: 8, s: 5.5, u: 18 }), ...running('hunter')],
        shapes: [
          { shape: 'ball', f: 8, s: 0, u: 22.5 },
          { shape: 'ball', f: 8, s: -5.5, u: 17 },
          { shape: 'ball', f: 8, s: 5.5, u: 17 },
        ],
      },
    ],
  },
  {
    type: 'cbd',
    rule: 28,
    variants: [{ id: 'one', hull: 'cargo', way: true, lights: [...mastheads('cargo'), ...column(['red', 'red', 'red'], CARGO_SIGNAL, 4.4), ...running('cargo')], shapes: hoist(['cylinder'], { ...CARGO_SIGNAL, u: 29 }, 0) }],
  },
  {
    type: 'tow',
    rule: 24,
    variants: [
      { id: 'short', hull: 'tug', way: true, lights: [...towMasts(2), ...running('tug'), light('towing', 'yellow', 'towing', { ...HULLS.tug.stern, u: 10.5 })], shapes: [] },
      { id: 'long', hull: 'tug', way: true, lights: [...towMasts(3), ...running('tug'), light('towing', 'yellow', 'towing', { ...HULLS.tug.stern, u: 10.5 })], shapes: hoist(['diamond'], { f: 3, s: 0, u: 21 }, 0) },
    ],
  },
  { type: 'push', rule: 24, variants: [{ id: 'one', hull: 'tug', way: true, lights: [...towMasts(2), ...running('tug')], shapes: [] }] },
  {
    type: 'pilot',
    rule: 29,
    variants: [
      { id: 'making', hull: 'pilot', way: true, lights: [...column(['white', 'red'], HULLS.pilot.fore, 2.4), ...running('pilot')], shapes: [] },
      { id: 'anchored', hull: 'pilot', way: false, lights: [...column(['white', 'red'], HULLS.pilot.fore, 2.4), light('anchor', 'white', 'allround', { f: 9, s: 0, u: 6 })], shapes: [{ shape: 'ball', f: 9, s: 0, u: 6 }] },
    ],
  },
  {
    type: 'anchor',
    rule: 30,
    variants: [
      { id: 'from50', hull: 'cargo', way: false, lights: cargoAnchor, shapes: [{ shape: 'ball', ...CARGO_FORE_BALL }] },
      { id: 'from100', hull: 'cargo', way: false, lights: [...cargoAnchor, ...cargoDeck], shapes: [{ shape: 'ball', ...CARGO_FORE_BALL }] },
      { id: 'under50', hull: 'coaster', way: false, lights: [light('anchor', 'white', 'allround', { f: 13, s: 0, u: 17 })], shapes: [{ shape: 'ball', f: 13, s: 0, u: 16 }] },
    ],
  },
  {
    type: 'aground',
    rule: 30,
    variants: [
      { id: 'from50', hull: 'cargo', way: false, lights: [...cargoAnchor, ...column(['red', 'red'], CARGO_SIGNAL, 5)], shapes: hoist(['ball', 'ball', 'ball'], CARGO_SIGNAL, 5) },
      { id: 'under50', hull: 'coaster', way: false, lights: [light('anchor', 'white', 'allround', { f: 13, s: 0, u: 17 }), ...column(['red', 'red'], { f: -8, s: 0, u: 24 }, 4)], shapes: hoist(['ball', 'ball', 'ball'], { f: -8, s: 0, u: 25 }, 3.8) },
    ],
  },
]

/** Masthead lights of a tug in one vertical line, from the top down. */
function towMasts(count: 2 | 3): ShipLight[] {
  return Array.from({ length: count }, (_, i) => light('masthead', 'white', 'masthead', { f: 3, s: 0, u: 26 - i * 3.6 }))
}

export const VESSELS: Readonly<Record<VesselType, Vessel>> = Object.fromEntries(VESSEL_LIST.map((v) => [v.type, v])) as Record<VesselType, Vessel>

export const isVesselType = (value: unknown): value is VesselType => (VESSEL_TYPES as readonly unknown[]).includes(value)

export function variantOf(type: VesselType, id: string | null | undefined): VesselVariant {
  const { variants } = VESSELS[type]
  return variants.find((v) => v.id === id) ?? variants[0]!
}

/** Any angle as −180 < a ≤ 180. */
export function norm180(deg: number): number {
  const a = ((deg % 360) + 360) % 360
  return a > 180 ? a - 360 : a
}

/** Sidelights are cut off 1° to 3° past the bow (Annex I), so both show to an observer right ahead. */
const BOW_OVERLAP = 1

/**
 * Whether a light can be seen by someone who bears `aspect` degrees from the ship's head (0 right ahead of her,
 * 90 on her starboard beam, −90 on her port beam, 180 astern).
 */
export function isLit(arc: LightArc, aspect: number): boolean {
  const a = norm180(aspect)
  switch (arc) {
    case 'allround':
      return true
    case 'masthead':
      return Math.abs(a) <= 112.5
    case 'starboard':
      return a >= -BOW_OVERLAP && a <= 112.5
    case 'port':
      return a <= BOW_OVERLAP && a >= -112.5
    case 'stern':
    case 'towing':
      return Math.abs(a) >= 112.5
  }
}

export const litLights = (lights: readonly ShipLight[], aspect: number): ShipLight[] => lights.filter((l) => isLit(l.arc, aspect))

/** Where a point of the ship appears to that observer: `x` to the right, `y` up, `near` towards the observer. */
export function project(point: ShipPoint, aspect: number): { x: number; y: number; near: number } {
  const a = (aspect * Math.PI) / 180
  // Someone on her starboard beam looks at her with the bow on the right; right ahead, her port side is on the right.
  return { x: point.f * Math.sin(a) - point.s * Math.cos(a), y: point.u, near: point.f * Math.cos(a) + point.s * Math.sin(a) }
}

/** From which side of the ship she is seen. */
export type SeenFrom = 'ahead' | 'starboardBow' | 'starboardBeam' | 'starboardQuarter' | 'astern' | 'portQuarter' | 'portBeam' | 'portBow'

export function seenFrom(aspect: number): SeenFrom {
  const a = norm180(aspect)
  const off = Math.abs(a)
  if (off <= 5) return 'ahead'
  if (off >= 175) return 'astern'
  const part = off < 80 ? 'Bow' : off <= 100 ? 'Beam' : 'Quarter'
  return `${a > 0 ? 'starboard' : 'port'}${part}` as SeenFrom
}

/**
 * What an observer can tell from the lights alone: their colours from the top down, and which of them stand in one
 * vertical line. Two vessels with the same signature cannot be told apart from there.
 */
export function lightSignature(lights: readonly ShipLight[], aspect: number, hull: Hull): string {
  const seen = litLights(lights, aspect)
    .filter((l) => l.name !== 'deck')
    .map((l) => ({ ...project(l, aspect), colour: l.colour }))
    .sort((a, b) => b.y - a.y || a.colour.localeCompare(b.colour))
  const near = hull.length * 0.05
  return seen.map((l, i) => `${i > 0 && Math.abs(l.x - seen[i - 1]!.x) <= near ? '|' : i > 0 ? '/' : ''}${l.colour}`).join('')
}

export const shapeSignature = (shapes: readonly ShipShape[]): string => shapes.map((s) => s.shape).join(',')
