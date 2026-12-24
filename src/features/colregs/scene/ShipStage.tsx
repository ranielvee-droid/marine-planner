import { type ReactNode, memo, useId, useMemo } from 'react'

import { cn } from '@/design/cn'
import { HULLS, type HullId, type VesselVariant, isLit } from '@/domain/colregs/vessels'
import { seededRandom } from '@/domain/study'

import { DayShapeMark } from './DayShapeMark'
import { Glow, GlowDefs } from './Glow'
import { lengthOf, shipScene, toScreen, topOf, waterline } from './hulls'
import { dayPaint, nightPaint } from './paint'
import { useRecentChange } from './useRecentChange'

/** Half the height of a shape, in metres of the drawing. */
const SHAPE_R: Record<HullId, number> = { cargo: 2.25, coaster: 1.7, workship: 2.05, hunter: 2, trawler: 1.75, tug: 2, pilot: 1.1, boat: 1, yacht: 1.4 }

export interface ShipStageProps {
  variant: VesselVariant
  /** Where the observer is, from the ship's head (−180 to 180, starboard positive). */
  aspect: number
  /** Lights against the night sky; else her shapes by day. */
  lit: boolean
  /** After dark, her outline, faint, so that it is clear where each light sits. */
  outline?: boolean
  /** What is seen, in words. Empty where the words beside the picture say it. */
  label: string
  className?: string
  /** Drawn over everything, in metres of the drawing (see `toScreen`). */
  children?: ReactNode
}

/** Posts for signals that hang clear of the masts of the model. */
function postsOf(variant: VesselVariant): { f: number; s: number; from: number; to: number }[] {
  const { deck, fore, aft } = HULLS[variant.hull]
  const posts = new Map<string, { f: number; s: number; from: number; to: number }>()
  for (const p of [...variant.lights.filter((l) => l.arc === 'allround' && l.name !== 'deck'), ...variant.shapes]) {
    if ([fore, aft].some((m) => m && Math.abs(m.f - p.f) < 1.5 && Math.abs(m.s - p.s) < 1)) continue
    const key = `${p.f} ${p.s}`
    posts.set(key, { f: p.f, s: p.s, from: deck, to: Math.max(p.u + 1.5, posts.get(key)?.to ?? 0) })
  }
  return [...posts.values()]
}

const WAVES = (() => {
  const random = seededRandom(11)
  return Array.from({ length: 26 }, () => {
    const near = random()
    return { x: (random() - 0.5) * 3.4, near, width: 0.03 + near * 0.09 }
  })
})()
const STARS = (() => {
  const random = seededRandom(5)
  return Array.from({ length: 34 }, () => ({ x: (random() - 0.5) * 3.2, y: random(), r: 0.0012 + random() * 0.0016 }))
})()

/** Sky, sea and stars; it does not change while the ship turns. */
const Backdrop = memo(function Backdrop({ id, width, horizon, lit }: { id: string; width: number; horizon: number; lit: boolean }) {
  const far = width * 6
  const fade = 'transition-opacity duration-600 ease-in-out motion-reduce:transition-none'
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={horizon - width * 0.62} y2={horizon}>
          <stop offset="0" stopColor="var(--color-sky-high)" />
          <stop offset="1" stopColor="var(--color-sky-low)" />
        </linearGradient>
        <linearGradient id={`${id}-sea`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={horizon} y2={width * 0.3}>
          <stop offset="0" stopColor="var(--color-sea-far)" />
          <stop offset="1" stopColor="var(--color-sea-near)" />
        </linearGradient>
        <linearGradient id={`${id}-dusk`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={horizon - width * 0.5} y2={horizon}>
          <stop offset="0" stopColor="var(--color-night)" />
          <stop offset="1" stopColor="var(--color-night-low)" />
        </linearGradient>
        <linearGradient id={`${id}-deep`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={horizon} y2={width * 0.24}>
          <stop offset="0" stopColor="var(--color-night)" />
          <stop offset="1" stopColor="var(--color-night-sea)" />
        </linearGradient>
      </defs>
      <rect x={-far} width={far * 2} y={horizon - far} height={far} fill={`url(#${id}-sky)`} />
      <rect x={-far} width={far * 2} y={horizon} height={far} fill={`url(#${id}-sea)`} />
      <g stroke="var(--color-foam)" strokeWidth={width * 0.004} strokeLinecap="round" opacity={0.42}>
        {WAVES.map((w, i) => {
          const y = horizon + width * (0.02 + w.near ** 1.6 * 0.34)
          return <line key={i} x1={w.x * width - (w.width * width) / 2} x2={w.x * width + (w.width * width) / 2} y1={y} y2={y} opacity={0.35 + w.near * 0.6} />
        })}
      </g>
      <g className={fade} style={{ opacity: lit ? 1 : 0 }}>
        <rect x={-far} width={far * 2} y={horizon - far} height={far} fill={`url(#${id}-dusk)`} />
        <rect x={-far} width={far * 2} y={horizon} height={far} fill={`url(#${id}-deep)`} />
        <g fill="var(--color-light-white)" opacity={0.6}>
          {STARS.map((s, i) => (
            <circle key={i} cx={s.x * width} cy={horizon - width * (0.12 + s.y * 0.6)} r={s.r * width} />
          ))}
        </g>
      </g>
    </>
  )
})

/** The ship herself, by day or as a dark outline. */
const ShipSolid = memo(function ShipSolid({ hull, aspect, posts, dusk }: { hull: HullId; aspect: number; posts: ReturnType<typeof postsOf>; dusk: boolean }) {
  const items = useMemo(() => shipScene(hull, aspect, posts), [hull, aspect, posts])
  const paint = dusk ? nightPaint : dayPaint
  const mast = lengthOf(hull) * 0.006
  return (
    <g strokeLinejoin="round">
      {items.map((item, i) =>
        item.kind === 'face' ? (
          // A hairline of the same colour closes the seams between two faces.
          <polygon key={i} points={item.points} fill={paint(item.paint, item.shade)} stroke={paint(item.paint, item.shade)} strokeWidth={mast * 0.25} />
        ) : (
          <line key={i} x1={item.x1} y1={item.y1} x2={item.x2} y2={item.y2} stroke={paint(dusk ? 'gear' : 'deck', dusk ? 0 : 0.7)} strokeWidth={mast} strokeLinecap="round" />
        ),
      )}
    </g>
  )
})

/**
 * A ship seen from any side, by day with her shapes or by night with the lights that can be seen from there. The
 * parent sets the size of the box; sky and sea fill it at any proportion.
 */
export function ShipStage({ variant, aspect, lit, outline = true, label, className, children }: ShipStageProps) {
  const id = useId()
  const { hull, lights, shapes, way } = variant
  const length = lengthOf(hull)
  const top = topOf(hull)
  // Wide enough for the ship from abeam, and high enough for her masts.
  const width = Math.max(length * 1.16, top * 2.1)
  const height = top * 1.5
  const horizon = -top * 0.2
  const posts = useMemo(() => postsOf(variant), [variant])
  const arriving = useRecentChange(lit, 1400) && lit
  const core = width * 0.0088
  const water = useMemo(() => waterline(hull, aspect), [hull, aspect])
  const wake = useMemo(() => {
    if (!way) return null
    const point = (f: number, s: number): string => {
      const p = toScreen({ f: f * length, s: s * length, u: 0 }, aspect)
      return `${p.x.toFixed(2)},${p.y.toFixed(2)}`
    }
    return { stern: [point(-0.44, -0.05), point(-0.44, 0.05), point(-1.15, 0.15), point(-1.15, -0.15)].join(' '), bow: [point(0.46, 0), point(0.2, 0.17), point(0.32, 0.05), point(0.32, -0.05), point(0.2, -0.17)].join(' ') }
  }, [way, length, aspect])
  const fade = 'transition-opacity duration-600 ease-in-out motion-reduce:transition-none'
  return (
    <svg {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} viewBox={`${-width / 2} ${-top * 1.16} ${width} ${height}`} preserveAspectRatio="xMidYMid meet" className={cn('block size-full overflow-visible', className)}>
      <defs>
        <GlowDefs id={id} />
      </defs>
      <Backdrop id={id} width={width} horizon={horizon} lit={lit} />
      <g className={fade} style={{ opacity: lit ? 0 : 1 }}>
        {/* Her shadow on the water, then the foam she pushes. */}
        <polygon points={water.map((p) => `${(p.x * 1.02).toFixed(2)},${(p.y + top * 0.035).toFixed(2)}`).join(' ')} fill="var(--color-ship-shade)" opacity={0.28} />
        {wake ? (
          <>
            <polygon points={wake.stern} fill="var(--color-foam)" opacity={0.3} />
            <polygon points={wake.bow} fill="var(--color-foam)" opacity={0.75} />
          </>
        ) : null}
        <ShipSolid hull={hull} aspect={aspect} posts={posts} dusk={false} />
        <g fill="var(--color-ship-shape)">
          {shapes.map((s, i) => {
            const p = toScreen(s, aspect)
            return (
              <g key={i} transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`}>
                <DayShapeMark shape={s.shape} r={SHAPE_R[hull]} />
              </g>
            )
          })}
        </g>
      </g>
      <g className={fade} style={{ opacity: lit && outline ? 1 : 0 }}>
        <ShipSolid hull={hull} aspect={aspect} posts={posts} dusk />
      </g>
      {lights.map((l, i) => {
        const on = lit && isLit(l.arc, aspect)
        const p = toScreen(l, aspect)
        const foot = toScreen({ ...l, u: 0 }, aspect)
        return (
          <g
            key={i}
            data-light={l.name}
            data-on={on}
            className="transition-opacity duration-(--duration-2) ease-out motion-reduce:transition-none"
            // At nightfall the lights come on one after the other; while she turns they switch at once.
            style={{ opacity: on ? 1 : 0, transitionDelay: arriving ? `${300 + i * 90}ms` : undefined }}
          >
            <ellipse cx={foot.x} cy={foot.y + l.u * 0.3 + core * 3} rx={core * 0.8} ry={core * 4.5} fill={`url(#${id}-${l.colour})`} />
            <g transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`}>
              <Glow id={id} colour={l.colour} r={l.name === 'deck' ? core * 0.6 : core} />
            </g>
          </g>
        )
      })}
      {children}
    </svg>
  )
}
