/**
 * The ships of the lights viewer as simple solids: outlines in metres (`f` forward, `s` to starboard, `u` up), cut
 * into flat faces and projected by `domain/colregs/vessels.project`. Drawn for this app; no model or picture of
 * anybody else is used.
 */
import { HULLS, type HullId, type ShipPoint, project } from '@/domain/colregs/vessels'

export type Paint = 'hull' | 'boot' | 'deck' | 'house' | 'gear' | 'funnel' | 'glass' | 'sail'

type Corner = readonly [f: number, s: number]

interface Box {
  /** Corners seen from above, clockwise from the bow; port side mirrored when `half`. */
  outline: readonly Corner[]
  from: number
  to: number
  paint: Paint
}

/** Solids on one base, drawn from the bottom up; the stacks are drawn from far to near. */
interface Stack {
  f: number
  s: number
  boxes: readonly Box[]
}

interface Model {
  /** Half outlines (starboard side) from the stem to the stern; the deck one with its height. */
  deck: readonly (readonly [f: number, s: number, u: number])[]
  water: readonly Corner[]
  stacks: readonly Stack[]
  /** Thin posts: base and top. */
  masts: readonly { f: number; s: number; from: number; to: number }[]
  sails?: readonly (readonly ShipPoint[])[]
}

const block = (f0: number, f1: number, half: number): Corner[] => [
  [f1, -half],
  [f1, half],
  [f0, half],
  [f0, -half],
]
const box = (f0: number, f1: number, half: number, from: number, to: number, paint: Paint): Box => ({ outline: block(f0, f1, half), from, to, paint })
const at = (f: number, boxes: readonly Box[], s = 0): Stack => ({ f, s, boxes })

/** A hull from its main sizes: `sheer` lifts the bow, `entry` is the length of the bow's curve. */
function hull(length: number, beam: number, deck: number, sheer: number, entry: number, stern = 0.86): Pick<Model, 'deck' | 'water'> {
  const l = length / 2
  const b = beam / 2
  const lift = (f: number): number => deck + sheer * Math.max(0, (f - (l - entry * 1.5)) / (entry * 1.5)) ** 2
  const curve: Corner[] = [
    [l, 0],
    [l - entry * 0.22, b * 0.46],
    [l - entry * 0.52, b * 0.8],
    [l - entry, b],
    [-l + length * 0.08, b],
    [-l, b * stern],
  ]
  return {
    deck: curve.map(([f, s]) => [f, s, lift(f)] as const),
    water: [
      [l - entry * 0.34, 0],
      [l - entry * 0.5, b * 0.34],
      [l - entry * 0.78, b * 0.66],
      [l - entry * 1.2, b * 0.92],
      [-l + length * 0.1, b * 0.92],
      [-l + length * 0.03, b * stern * 0.72],
    ],
  }
}

const COASTER: Model = {
  ...hull(48, 10, 5.5, 3.2, 10),
  stacks: [at(3, [box(-7, 14, 3.9, 5.5, 7.4, 'gear')]), at(-15, [box(-20, -10, 4.4, 5.5, 10.5, 'house'), box(-16.5, -10, 4.7, 10.5, 13.6, 'house'), box(-16.7, -9.8, 4.75, 11.6, 12.8, 'glass')]), at(-18.6, [box(-20, -17.6, 1.2, 10.5, 15, 'funnel')])],
  masts: [{ f: 13, s: 0, from: 7.4, to: 21 }],
}

const WORK_HOUSE = at(26, [box(19, 34, 7.4, 7, 14, 'house'), box(21, 32, 7.8, 14, 19, 'house'), box(20.8, 32.2, 7.9, 15.6, 17.6, 'glass')])

const MODELS: Record<HullId, Model> = {
  cargo: {
    ...hull(100, 17, 8, 5, 18),
    stacks: [
      ...[25, 10, -5].map((f) => at(f, [box(f - 6, f + 6, 6.6, 8, 10.6, 'gear')])),
      at(-35, [box(-43, -28, 7.4, 8, 20, 'house'), box(-38, -28, 8.5, 20, 24.6, 'house'), box(-38.2, -27.8, 8.55, 21.4, 23.2, 'glass')]),
      at(-41, [box(-43, -39.4, 2, 20, 28, 'funnel')]),
    ],
    masts: [
      { f: 36, s: 0, from: 9.6, to: 25 },
      { f: -31, s: 0, from: 24.6, to: 36 },
      { f: 17.5, s: 0, from: 8, to: 17 },
      { f: 2.5, s: 0, from: 8, to: 17 },
    ],
  },
  coaster: COASTER,
  workship: {
    ...hull(84, 17, 7, 4.5, 15),
    stacks: [WORK_HOUSE, at(17, [box(15.4, 18.4, 1.8, 7, 20, 'funnel')], 0), at(-14, [box(-18, -10, 4.4, 7, 11, 'gear')]), at(-32, [box(-37, -28, 6, 7, 8.6, 'gear')])],
    masts: [
      { f: 26, s: 0, from: 19, to: 37.5 },
      { f: 4, s: 0, from: 7, to: 46 },
    ],
  },
  hunter: {
    ...hull(60, 11, 6, 3.4, 13),
    stacks: [at(8, [box(-6, 16, 4.6, 6, 11.5, 'house'), box(5, 14, 4.9, 11.5, 15.4, 'house'), box(4.8, 14.2, 4.95, 12.6, 14.2, 'glass')]), at(-3, [box(-5.4, -1.4, 1.7, 11.5, 16.5, 'funnel')]), at(-18, [box(-22, -14, 3, 6, 8, 'gear')])],
    masts: [{ f: 8, s: 0, from: 15.4, to: 26 }],
  },
  trawler: {
    ...hull(48, 11, 6, 4.4, 11),
    stacks: [at(11, [box(3, 16, 4.4, 6, 11, 'house'), box(5, 14, 4.7, 11, 15, 'house'), box(4.8, 14.2, 4.75, 12.2, 13.8, 'glass')]), at(-19, [box(-21, -17, 4.8, 6, 7.4, 'gear')])],
    masts: [
      { f: 7, s: 0, from: 15, to: 26 },
      { f: -8, s: 0, from: 6, to: 31 },
      { f: -19, s: 4, from: 6, to: 15 },
      { f: -19, s: -4, from: 6, to: 15 },
    ],
  },
  tug: {
    ...hull(40, 12, 5, 3.4, 9, 0.92),
    stacks: [at(5, [box(-3, 11, 4.4, 5, 9.6, 'house'), box(1, 9, 4, 9.6, 14, 'house'), box(0.8, 9.2, 4.05, 10.8, 12.8, 'glass')]), at(-4, [box(-5.2, -2.6, 1.2, 9.6, 14.4, 'funnel')], 0), at(-12, [box(-13.6, -10.4, 1.6, 5, 6.8, 'gear')])],
    masts: [{ f: 3, s: 0, from: 14, to: 27 }],
  },
  pilot: {
    ...hull(22, 6.4, 3, 1.4, 7),
    stacks: [at(1, [box(-4, 5, 2.3, 3, 5.2, 'house'), box(-3, 3.6, 2.1, 5.2, 7.4, 'house'), box(-3.2, 3.8, 2.15, 5.7, 6.9, 'glass')])],
    masts: [{ f: 0, s: 0, from: 7.4, to: 13.6 }],
  },
  boat: {
    ...hull(20, 6, 3, 1.2, 7),
    stacks: [at(1, [box(-5, 4.6, 2.2, 3, 5.4, 'house'), box(-3.6, 3, 2, 5.4, 7.6, 'house'), box(-3.8, 3.2, 2.05, 5.9, 7.1, 'glass')])],
    masts: [{ f: 0, s: 0, from: 7.6, to: 12 }],
  },
  yacht: {
    ...hull(20, 5.6, 2.6, 0.7, 9, 0.7),
    stacks: [at(0, [box(-4, 4, 1.4, 2.6, 3.8, 'house')])],
    masts: [{ f: 1.5, s: 0, from: 2.6, to: 26.4 }],
    sails: [
      [
        { f: 1, s: 0, u: 5 },
        { f: -8, s: 2.6, u: 5.4 },
        { f: 1, s: 0, u: 25 },
      ],
      [
        { f: 9.4, s: 0, u: 3.6 },
        { f: 1.6, s: 2.4, u: 4.6 },
        { f: 1.8, s: 0, u: 22 },
      ],
    ],
  },
}

/** The camera looks down a little, so the deck shows and the sea has depth. */
const DOWN = (4.5 * Math.PI) / 180
const [SIN, COS] = [Math.sin(DOWN), Math.cos(DOWN)]

export interface ScreenPoint {
  x: number
  /** Down, as in SVG. */
  y: number
  near: number
}

export function toScreen(point: ShipPoint, aspect: number): ScreenPoint {
  const { x, y, near } = project(point, aspect)
  return { x, y: near * SIN - y * COS, near }
}

export type SceneItem = { kind: 'face'; points: string; paint: Paint; shade: number } | { kind: 'mast'; x1: number; y1: number; x2: number; y2: number }

const text = (points: readonly ScreenPoint[]): string => points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')

/** How much a wall is turned from the light, which comes from the left behind the observer: 0 to 1. Null if it faces away. */
function shadeOf(a: Corner, b: Corner, aspect: number): number | null {
  // Outward normal of an outline that runs clockwise seen from above.
  const n = { f: b[1] - a[1], s: a[0] - b[0] }
  const length = Math.hypot(n.f, n.s)
  if (length === 0) return null
  const { x, near } = project({ f: n.f / length, s: n.s / length, u: 0 }, aspect)
  return near <= 0.002 ? null : Math.max(0, Math.min(1, 0.5 + x * 0.42 - near * 0.18))
}

function drawBox({ outline, from, to, paint }: Box, aspect: number): SceneItem[] {
  const faces: SceneItem[] = []
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!
    const shade = shadeOf(a, b, aspect)
    if (shade === null) return
    const corner = ([f, s]: Corner, u: number): ScreenPoint => toScreen({ f, s, u }, aspect)
    faces.push({ kind: 'face', points: text([corner(a, from), corner(b, from), corner(b, to), corner(a, to)]), paint, shade })
  })
  if (paint !== 'glass') faces.push({ kind: 'face', points: text(outline.map(([f, s]) => toScreen({ f, s, u: to }, aspect))), paint, shade: 0.12 })
  return faces
}

function drawHull(model: Model, aspect: number): SceneItem[] {
  const both = <T extends readonly number[]>(half: readonly T[]): T[] => [...half, ...[...half].reverse().map((p) => [p[0]!, -p[1]!, ...p.slice(2)] as unknown as T)]
  const deck = both(model.deck)
  const water = both(model.water)
  const faces: SceneItem[] = []
  const strip = (low: number, high: number, paint: Paint): void => {
    deck.forEach((d0, i) => {
      const j = (i + 1) % deck.length
      const d1 = deck[j]!
      const [w0, w1] = [water[i]!, water[j]!]
      const shade = shadeOf([d0[0], d0[1]], [d1[0], d1[1]], aspect)
      if (shade === null) return
      const mix = (d: readonly [number, number, number], w: Corner, part: number): ScreenPoint => toScreen({ f: w[0] + (d[0] - w[0]) * part, s: w[1] + (d[1] - w[1]) * part, u: d[2] * part }, aspect)
      faces.push({ kind: 'face', points: text([mix(d0, w0, low), mix(d1, w1, low), mix(d1, w1, high), mix(d0, w0, high)]), paint, shade })
    })
  }
  strip(0, 0.2, 'boot')
  strip(0.2, 1, 'hull')
  faces.push({ kind: 'face', points: text(deck.map(([f, s, u]) => toScreen({ f, s, u }, aspect))), paint: 'deck', shade: 0.05 })
  return faces
}

/** Everything of the ship that can be seen from `aspect`, from the back to the front. */
export function shipScene(id: HullId, aspect: number, posts: readonly { f: number; s: number; from: number; to: number }[] = []): SceneItem[] {
  const model = MODELS[id]
  const parts: { near: number; items: SceneItem[] }[] = [
    ...model.stacks.map((stack) => ({ near: project({ f: stack.f, s: stack.s, u: 0 }, aspect).near, items: stack.boxes.flatMap((b) => drawBox(b, aspect)) })),
    ...[...model.masts, ...posts].map((m) => {
      const [a, b] = [toScreen({ f: m.f, s: m.s, u: m.from }, aspect), toScreen({ f: m.f, s: m.s, u: m.to }, aspect)]
      return { near: a.near, items: [{ kind: 'mast' as const, x1: a.x, y1: a.y, x2: b.x, y2: b.y }] }
    }),
    ...(model.sails ?? []).map((sail) => {
      const points = sail.map((p) => toScreen(p, aspect))
      return { near: points.reduce((sum, p) => sum + p.near, 0) / points.length, items: [{ kind: 'face' as const, points: text(points), paint: 'sail' as const, shade: 0.1 + 0.16 * Math.abs(Math.cos((aspect * Math.PI) / 180)) }] }
    }),
  ]
  return [...drawHull(model, aspect), ...parts.sort((a, b) => a.near - b.near).flatMap((p) => p.items)]
}

/** The ship's outline on the water, seen from the side of the observer: for the bow wave and the shadow. */
export function waterline(id: HullId, aspect: number): ScreenPoint[] {
  const { water } = MODELS[id]
  return [...water, ...[...water].reverse().map(([f, s]) => [f, -s] as const)].map(([f, s]) => toScreen({ f, s, u: 0 }, aspect))
}

/** The deck outline seen from above, in metres: x to starboard, y towards the stern. For charts and plans. */
export function planPath(id: HullId): string {
  const { deck } = MODELS[id]
  const right = deck.map(([f, s]) => `${s.toFixed(2)} ${(-f).toFixed(2)}`)
  const left = [...deck].reverse().map(([f, s]) => `${(-s).toFixed(2)} ${(-f).toFixed(2)}`)
  return `M${[...right, ...left].join(' L')} Z`
}

/** Height of the highest mast. */
export const topOf = (id: HullId): number => Math.max(...MODELS[id].masts.map((m) => m.to))
export const lengthOf = (id: HullId): number => HULLS[id].length
