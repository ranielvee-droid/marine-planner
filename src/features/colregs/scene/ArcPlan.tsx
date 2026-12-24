import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

import { cn } from '@/design/cn'
import { ARCS, type HullId, type LightArc, type ShipLight, arcDegrees, isLit, norm180 } from '@/domain/colregs/vessels'

import { lengthOf, planPath } from './hulls'
import { LIGHT_VAR } from './paint'
import { polar, wedge } from './polar'

/** Where each arc ends, from outside in, so that none hides another. */
const RADIUS: Record<LightArc, number> = { masthead: 82, port: 64, starboard: 64, stern: 64, towing: 47, allround: 47 }
const ORDER: readonly LightArc[] = ['masthead', 'port', 'starboard', 'stern', 'towing', 'allround']
/** Where the degrees are written, from the bow. */
const LABEL_AT: Record<LightArc, readonly [angle: number, r: number]> = { masthead: [0, 73], port: [-62, 53], starboard: [62, 53], stern: [180, 56], towing: [180, 38], allround: [90, 38] }

export interface ArcPlanProps {
  hull: HullId
  lights: readonly ShipLight[]
  /** Where the eye is, from the ship's head. Null: only the arcs, all of them lit. */
  aspect: number | null
  onAspect?: (aspect: number) => void
  label: string
  /** Write the degrees of each arc into it. */
  degrees?: boolean
  className?: string
}

/** The ship from above with the arcs of her lights, and the observer's eye, which can be pulled round her. */
export function ArcPlan({ hull, lights, aspect, onAspect, label, degrees = true, className }: ArcPlanProps) {
  const svg = useRef<SVGSVGElement>(null)
  const arcs = ORDER.flatMap((arc) => {
    const light = lights.find((l) => l.arc === arc && l.name !== 'deck')
    return light ? [{ arc, colour: light.colour }] : []
  })
  const angleOf = (e: PointerEvent<SVGElement>): number | null => {
    const box = svg.current?.getBoundingClientRect()
    if (!box) return null
    const [x, y] = [e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2]
    return Math.hypot(x, y) < 8 ? null : norm180(Math.round((Math.atan2(x, -y) * 180) / Math.PI))
  }
  const move = (e: PointerEvent<SVGElement>): void => {
    const angle = angleOf(e)
    if (angle !== null) onAspect?.(angle)
  }
  const onKeyDown = (e: KeyboardEvent<SVGGElement>): void => {
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]
    if (!step || aspect === null) return
    e.preventDefault()
    onAspect?.(norm180(aspect + step))
  }
  const scale = 46 / lengthOf(hull)
  const eye = aspect === null ? null : polar(aspect, 91).split(' ')
  return (
    <svg ref={svg} viewBox="-100 -100 200 200" className={cn('block aspect-square w-full rounded-inner bg-night', className)} role={onAspect ? 'group' : 'img'} aria-label={label} onPointerDown={onAspect ? move : undefined}>
      {arcs.map(({ arc, colour }) => {
        const on = aspect === null || isLit(arc, aspect)
        const [angle, r] = LABEL_AT[arc]
        return (
          <g key={arc} className="transition-opacity duration-(--duration-2) ease-out" style={{ opacity: on ? 1 : 0.34 }} data-arc={arc} data-on={on}>
            <path d={wedge(ARCS[arc], RADIUS[arc])} fill={LIGHT_VAR[colour]} fillOpacity={arc === 'masthead' ? 0.15 : 0.3} stroke={LIGHT_VAR[colour]} strokeWidth={0.9} strokeLinejoin="round" />
            {degrees ? (
              <text x={polar(angle, r).split(' ')[0]} y={polar(angle, r).split(' ')[1]} dy="0.35em" textAnchor="middle" fontSize={9.5} className="numerals fill-light-white font-strong">
                {arcDegrees(arc)}°
              </text>
            ) : null}
          </g>
        )
      })}
      <path d={planPath(hull)} transform={`scale(${scale})`} fill="var(--color-ship-gear)" stroke="var(--color-ship-shade)" strokeWidth={0.8 / scale} strokeLinejoin="round" />
      {eye ? (
        <>
          <line x1={0} y1={0} x2={eye[0]} y2={eye[1]} stroke="var(--color-night-ink)" strokeWidth={0.9} strokeDasharray="2.5 3" />
          <g
            transform={`translate(${eye.join(' ')})`}
            tabIndex={onAspect ? 0 : undefined}
            role={onAspect ? 'slider' : undefined}
            aria-label={onAspect ? label : undefined}
            aria-valuemin={onAspect ? -180 : undefined}
            aria-valuemax={onAspect ? 180 : undefined}
            aria-valuenow={onAspect ? (aspect ?? 0) : undefined}
            onKeyDown={onKeyDown}
            onPointerDown={(e) => {
              if (!onAspect) return
              e.stopPropagation()
              e.currentTarget.setPointerCapture?.(e.pointerId)
            }}
            onPointerMove={(e) => (onAspect && e.currentTarget.hasPointerCapture?.(e.pointerId) ? move(e) : undefined)}
            className={cn(onAspect && 'cursor-grab touch-none active:cursor-grabbing')}
          >
            <circle r={20} fill="transparent" />
            <circle r={7.6} fill="var(--color-accent)" stroke="var(--color-light-white)" strokeWidth={1.4} />
            <path d="M-4.4 0 Q0 -4.4 4.4 0 Q0 4.4 -4.4 0 Z" fill="none" stroke="var(--color-light-white)" strokeWidth={1.1} />
            <circle r={1.4} fill="var(--color-light-white)" />
          </g>
        </>
      ) : null}
    </svg>
  )
}
