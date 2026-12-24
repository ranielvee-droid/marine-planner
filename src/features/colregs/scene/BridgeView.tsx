import { useId } from 'react'

import { cn } from '@/design/cn'
import { type ShipState, bearingTo, norm360, rangeTo } from '@/domain/colregs/encounter'
import { litLights, norm180, variantOf } from '@/domain/colregs/vessels'
import { seededRandom } from '@/domain/study'

import { Glow, GlowDefs } from './Glow'
import { toScreen } from './hulls'
import { useBoxSize } from './useBoxSize'

/** From the bottom of the picture, in px: the numbers, the scale and the horizon. */
const [NUMBERS, SCALE, HORIZON] = [10, 28, 66] as const

const STARS = (() => {
  const random = seededRandom(23)
  return Array.from({ length: 150 }, () => ({ bearing: random() * 360, y: random(), r: 0.6 + random() * 0.8 }))
})()

export interface BridgeViewProps {
  own: ShipState
  other: ShipState
  /** True bearing of the other ship when it began; a mark stays there. */
  first: number
  label: string
  /** Word beside the mark. */
  mark: string
  className?: string
}

const SHIP = variantOf('power', 'long')

/**
 * The other ship's lights as seen from the own bridge at night, looking straight at her, over a scale of true bearings.
 * When the scale stands still under her lights, the bearing is steady.
 */
export function BridgeView({ own, other, first, label, mark, className }: BridgeViewProps) {
  const id = useId()
  const [box, { width: w, height: h }] = useBoxSize<HTMLDivElement>()
  // About 60 degrees of the horizon on a phone, more on a wide screen.
  const degree = Math.max(5, Math.min(8, w / 60))
  const span = w / degree
  const [horizon, scale] = [h - HORIZON, h - SCALE]
  const bearing = bearingTo(own, other)
  const aspect = norm180(bearingTo(other, own) - other.course)
  // Far smaller than drawn at any range; enlarged so that her lights can be told apart, more so when she is far.
  const size = Math.max(0.55, Math.min(1.7, 1.75 / Math.sqrt(Math.max(0.6, rangeTo(own, other))))) * Math.min(1, horizon / 100)
  const x = (b: number): number => w / 2 + norm180(b - bearing) * degree
  const ticks = Array.from({ length: Math.ceil(span / 5) + 1 }, (_, i) => Math.ceil((bearing - span / 2) / 5) * 5 + i * 5)
  const markX = Math.max(8, Math.min(w - 8, x(first)))
  const end = markX > w - 60 ? 'end' : markX < 60 ? 'start' : 'middle'
  return (
    <div ref={box} className={cn('relative w-full overflow-hidden rounded-inner bg-night', className)}>
      <svg role="img" aria-label={label} width={w} height={h} className="absolute inset-0 block">
        <defs>
          <GlowDefs id={id} />
          <linearGradient id={`${id}-sky`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--color-night)" />
            <stop offset="1" stopColor="var(--color-night-low)" />
          </linearGradient>
        </defs>
        <rect width={w} height={Math.max(0, horizon)} fill={`url(#${id}-sky)`} />
        <rect width={w} y={horizon} height={HORIZON} fill="var(--color-night-sea)" />
        <g fill="var(--color-light-white)" opacity={0.55}>
          {STARS.map((s, i) => {
            const at = x(s.bearing)
            return at > 0 && at < w ? <circle key={i} cx={at.toFixed(1)} cy={(8 + s.y * (horizon - 24)).toFixed(1)} r={s.r} /> : null
          })}
        </g>
        <g transform={`translate(${w / 2} ${horizon})`}>
          {litLights(SHIP.lights, aspect).map((l) => {
            const p = toScreen(l, aspect)
            return (
              <g key={l.name}>
                <ellipse cx={p.x * size} cy={8 + l.u * 0.14} rx={1.8} ry={7} fill={`url(#${id}-${l.colour})`} />
                <g transform={`translate(${(p.x * size).toFixed(2)} ${(p.y * size).toFixed(2)})`}>
                  <Glow id={id} colour={l.colour} r={2 + size * 0.9} />
                </g>
              </g>
            )
          })}
        </g>
        <g stroke="var(--color-night-ink)" strokeWidth={1}>
          <line x2={w} y1={scale} y2={scale} opacity={0.5} />
          {ticks.map((b) => (
            <line key={b} x1={x(b).toFixed(2)} x2={x(b).toFixed(2)} y1={scale - (b % 10 === 0 ? 9 : 5)} y2={scale} />
          ))}
        </g>
        <g className="numerals fill-night-ink" fontSize={13} textAnchor="middle">
          {ticks
            .filter((b) => b % 10 === 0)
            .map((b) => (
              <text key={b} x={x(b).toFixed(2)} y={h - NUMBERS}>
                {String(norm360(b)).padStart(3, '0')}
              </text>
            ))}
        </g>
        {/* Straight below her, and where she was when it began. */}
        <path d={`M${w / 2} ${scale - 1} l-6 -11 h12 Z`} fill="var(--color-light-white)" />
        <g transform={`translate(${markX.toFixed(2)} ${scale})`}>
          <line y1={-18} stroke="var(--color-light-yellow)" strokeWidth={2} />
          <text y={-22} x={end === 'end' ? 5 : end === 'start' ? -5 : 0} textAnchor={end} fontSize={13} className="fill-light-yellow">
            {mark}
          </text>
        </g>
      </svg>
    </div>
  )
}
