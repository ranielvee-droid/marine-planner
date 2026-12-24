import { type ReactNode, useCallback, useRef, type KeyboardEvent, type PointerEvent } from 'react'

import { cn } from '@/design/cn'
import { type Run, STEP, type ShipState, bearingTo, norm360, rangeTo, sampleAt } from '@/domain/colregs/encounter'

import { planPath } from './hulls'
import { type SeaView, fitTracks, useGlidingView } from './useView'
import { useBoxSize } from './useBoxSize'

const PLAN = planPath('cargo')
/** Length of a drawn ship in px, far larger than to scale; less on a low chart, where the tracks are short as well. */
const shipPx = (height: number): number => (height < LOW ? 32 : 44)
const LOW = 235
/** Height kept free for the scale at the bottom, px. */
const SCALE_STRIP = 26
/** Distance of the course handle from the middle of the ship. */
const HANDLE_PX = 66
const COLOUR = { own: 'var(--color-accent)', other: 'var(--color-ship-other)' } as const

export interface SeaChartProps {
  run: Run
  /** Minutes into the run. */
  at: number
  label: string
  names: { own: string; other: string }
  /** Words for the distance at the closest point. */
  closest: string
  scaleLabel: string
  /** With these the other ship can be moved and turned while the run stands at its start. */
  onMove?: (bearing: number, range: number) => void
  onTurn?: (course: number) => void
  /** Called when a drag begins and ends, so that the chart holds still under the finger. */
  onDrag?: (dragging: boolean) => void
  dragging?: boolean
  handles?: { move: string; turn: string }
  /** Moments at which a ship sounds her whistle, minutes. */
  blasts?: readonly { at: number; who: 'own' | 'other' }[]
  /** Minutes a second at which it plays, for the length of the sound rings. */
  rate?: number
  className?: string
  children?: ReactNode
}

function path(track: readonly ShipState[], to: number, px: (s: { x: number; y: number }) => { x: number; y: number }): string {
  const last = Math.floor(to / STEP)
  const out: string[] = []
  // Every fourth sample is enough for a smooth line.
  for (let i = 0; i < last; i += 4) {
    const p = px(track[i]!)
    out.push(`${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
  }
  const end = px(sampleAt(track, to))
  out.push(`${end.x.toFixed(1)} ${end.y.toFixed(1)}`)
  return `M${out.join(' L')}`
}

/**
 * Two ships on a chart, north up: where they were (solid), where they would go if nobody acted (dashed), and the line
 * of bearing between them every three minutes. Parallel lines mean a steady bearing.
 */
export function SeaChart({ run, at, label, names, closest, scaleLabel, onMove, onTurn, onDrag, dragging = false, handles, blasts, rate = 1, className, children }: SeaChartProps) {
  const [box, size] = useBoxSize<HTMLDivElement>()
  const ready = size.width > 0
  // The strip along the bottom belongs to the scale.
  const fit = fitTracks([run.own, run.other], size.width, size.height - SCALE_STRIP, size.height < LOW ? 32 : 46)
  fit.y -= SCALE_STRIP / 2 / fit.scale
  const view = useGlidingView(fit, ready, dragging)
  return (
    <div ref={box} className={cn('relative overflow-hidden bg-chart-sea select-none', className)} role={onMove ? 'group' : undefined} aria-label={onMove ? label : undefined}>
      {ready ? (
        <Drawing {...{ run, at, label, names, closest, scaleLabel, onMove, onTurn, onDrag, handles, blasts, rate }} view={view} width={size.width} height={size.height} />
      ) : null}
      {children}
    </div>
  )
}

interface DrawingProps extends Omit<SeaChartProps, 'className' | 'children' | 'dragging'> {
  view: SeaView
  width: number
  height: number
}

function Drawing({ run, at, label, names, closest, scaleLabel, onMove, onTurn, onDrag, handles, blasts, rate = 1, view, width, height }: DrawingProps) {
  const px = useCallback((s: { x: number; y: number }) => ({ x: width / 2 + (s.x - view.x) * view.scale, y: height / 2 - (s.y - view.y) * view.scale }), [view, width, height])
  const own = sampleAt(run.own, at)
  const other = sampleAt(run.other, at)
  const [a, b] = [px(own), px(other)]
  const start = { own: run.own[0]!, other: run.other[0]! }
  const still = at === 0
  const near = run.closest
  const [nearOwn, nearOther] = [px(sampleAt(run.own, near.at)), px(sampleAt(run.other, near.at))]
  const passed = at >= near.at && at > 0

  // One line for every mile, on whole miles.
  const grid = (from: number, to: number): number[] => Array.from({ length: Math.max(0, Math.floor(to) - Math.ceil(from) + 1) }, (_, i) => Math.ceil(from) + i)
  const [halfW, halfH] = [width / 2 / view.scale, height / 2 / view.scale]
  const xs = grid(view.x - halfW, view.x + halfW)
  const ys = grid(view.y - halfH, view.y + halfH)
  const bearings = Array.from({ length: Math.floor(Math.min(at, near.at) / 3) + 1 }, (_, i) => i * 3)
  const minutes = Array.from({ length: Math.floor(at / 2) }, (_, i) => (i + 1) * 2)

  const ahead = (s: ShipState, miles: number): { x: number; y: number } => {
    const r = (s.course * Math.PI) / 180
    return px({ x: s.x + Math.sin(r) * miles, y: s.y + Math.cos(r) * miles })
  }
  // The dashed lines reach a little past the point where the two would be closest without any action.
  const lineFor = (s: ShipState): number => (s.speed / 60) * Math.max(6, run.end)

  // Labels stand on the side away from the other ship.
  const side = a.x <= b.x ? 1 : -1
  const tag = (p: { x: number; y: number }, dir: number, text: string, who: 'own' | 'other') => {
    // No room beside her: under her, kept inside the chart.
    const wide = text.length * 7.6 + 22
    const beside = dir > 0 ? p.x + 24 + wide < width : p.x - 24 - wide > 0
    const x = beside ? p.x + (dir > 0 ? 24 : -24 - wide) : Math.max(6, Math.min(width - wide - 6, p.x - wide / 2))
    const y = beside ? p.y - 12 : p.y + (p.y > height - 70 ? -58 : 32)
    return (
    <span
      className={cn('pointer-events-none absolute top-0 left-0 rounded-pill py-0.5 text-center text-label font-strong whitespace-nowrap', who === 'own' ? 'bg-accent text-on-accent' : 'bg-ship-other text-on-accent')}
      style={{ width: wide, transform: `translate(${x.toFixed(1)}px, ${Math.max(4, Math.min(height - 30, y)).toFixed(1)}px)` }}
    >
      {text}
    </span>
    )
  }

  return (
    <>
      <svg width={width} height={height} className="absolute inset-0 block" role={onMove ? 'presentation' : 'img'} aria-label={onMove ? undefined : label}>
        <g stroke="var(--color-chart-line)" strokeWidth={1} opacity={0.6}>
          {xs.map((x) => (
            <line key={`x${x}`} x1={px({ x, y: 0 }).x} x2={px({ x, y: 0 }).x} y1={0} y2={height} />
          ))}
          {ys.map((y) => (
            <line key={`y${y}`} y1={px({ x: 0, y }).y} y2={px({ x: 0, y }).y} x1={0} x2={width} />
          ))}
        </g>
        <g strokeWidth={2} strokeDasharray="2 7" strokeLinecap="round" fill="none" opacity={0.7}>
          {(['own', 'other'] as const).map((who) => {
            const [from, to] = [px(start[who]), ahead(start[who], lineFor(start[who]))]
            return <line key={who} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={COLOUR[who]} />
          })}
        </g>
        <g stroke="var(--color-text-faint)" strokeWidth={1}>
          {bearings.map((t) => {
            const [p, q] = [px(sampleAt(run.own, t)), px(sampleAt(run.other, t))]
            return <line key={t} x1={p.x} y1={p.y} x2={q.x} y2={q.y} opacity={0.34} />
          })}
          {passed ? null : <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} opacity={0.75} />}
        </g>
        {(['own', 'other'] as const).map((who) => (
          <g key={who}>
            <path d={path(run[who], at, px)} fill="none" stroke={COLOUR[who]} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            {minutes.map((t) => {
              const p = px(sampleAt(run[who], t))
              return <circle key={t} cx={p.x} cy={p.y} r={2.6} fill="var(--color-surface)" stroke={COLOUR[who]} strokeWidth={1.5} />
            })}
          </g>
        ))}
        {passed && !run.collision ? (
          <g>
            <line x1={nearOwn.x} y1={nearOwn.y} x2={nearOther.x} y2={nearOther.y} stroke="var(--color-text)" strokeWidth={2} />
            <circle cx={nearOwn.x} cy={nearOwn.y} r={4} fill="var(--color-text)" />
            <circle cx={nearOther.x} cy={nearOther.y} r={4} fill="var(--color-text)" />
          </g>
        ) : null}
        {blasts?.map((blast, i) => {
          // Three rings run out from the ship while her whistle sounds.
          const age = (at - blast.at) / rate
          if (age < 0 || age > 1.5 || still) return null
          const p = blast.who === 'own' ? a : b
          return [0, 0.3, 0.6].map((wait) => {
            const part = (age - wait) / 0.9
            return part <= 0 || part >= 1 ? null : <circle key={`${i} ${wait}`} cx={p.x} cy={p.y} r={16 + part * 34} fill="none" stroke={COLOUR[blast.who]} strokeWidth={2.5} opacity={(1 - part) * 0.8} />
          })
        })}
        {([
          ['other', other, b],
          ['own', own, a],
        ] as const).map(([who, ship, p]) => (
          <g key={who} transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${ship.course.toFixed(2)})`} data-ship={who}>
            {/* Half as broad again as a ship, so that she reads as one at this size. */}
            <path d={PLAN} transform={`scale(${(shipPx(height) / 100) * 1.55} ${shipPx(height) / 100})`} fill={COLOUR[who]} stroke="var(--color-surface)" strokeWidth={4} strokeLinejoin="round" />
            <rect x={-3} y={9} width={6} height={5.4} rx={1.2} fill="var(--color-surface)" opacity={0.92} />
          </g>
        ))}
        {run.collision && at >= run.end ? (
          <g transform={`translate(${((a.x + b.x) / 2).toFixed(1)} ${((a.y + b.y) / 2).toFixed(1)})`} stroke="var(--color-status-overdue-solid)" strokeWidth={4} strokeLinecap="round" data-testid="chart-collision">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (
              <line key={turn} y1={-26} y2={-36} transform={`rotate(${turn})`} />
            ))}
          </g>
        ) : null}
        {/* One mile. */}
        <g transform={`translate(14 ${height - 14})`} stroke="var(--color-text)" strokeWidth={2} fill="none">
          <path d={`M0 -6 V0 H${view.scale.toFixed(1)} V-6`} />
        </g>
      </svg>
      <span className="pointer-events-none absolute text-label text-text" style={{ left: 20, bottom: 20 }}>
        {scaleLabel}
      </span>
      {passed && !run.collision ? (
        <span
          className="pointer-events-none absolute top-0 left-0 rounded-pill bg-surface px-2.5 py-0.5 text-label font-strong whitespace-nowrap text-text shadow-(--shadow-soft-raised-1)"
          style={{ transform: `translate(${Math.max(60, Math.min(width - 60, (nearOwn.x + nearOther.x) / 2)).toFixed(1)}px, ${Math.max(4, Math.min(height - 34, (nearOwn.y + nearOther.y) / 2 + 10)).toFixed(1)}px) translateX(-50%)` }}
          data-testid="chart-closest"
        >
          {closest}
        </span>
      ) : null}
      {tag(a, -side, names.own, 'own')}
      {tag(b, side, names.other, 'other')}
      {still && onMove && onTurn && handles ? <Handles {...{ own, other, b, px, onMove, onTurn, onDrag, handles, width, height, view }} /> : null}
    </>
  )
}

interface HandlesProps {
  own: ShipState
  other: ShipState
  b: { x: number; y: number }
  view: SeaView
  width: number
  height: number
  onMove: (bearing: number, range: number) => void
  onTurn: (course: number) => void
  onDrag?: (dragging: boolean) => void
  handles: { move: string; turn: string }
}

/** Two places to take hold of the other ship: herself, to move her, and a knob ahead of her, to turn her. */
function Handles({ own, other, b, view, width, height, onMove, onTurn, onDrag, handles }: HandlesProps) {
  const r = (other.course * Math.PI) / 180
  const knob = { x: b.x + Math.sin(r) * HANDLE_PX, y: b.y - Math.cos(r) * HANDLE_PX }
  const held = useRef(false)
  const point = (e: PointerEvent<HTMLButtonElement>): { x: number; y: number } => {
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  const sea = (p: { x: number; y: number }): { x: number; y: number } => ({ x: view.x + (p.x - width / 2) / view.scale, y: view.y - (p.y - height / 2) / view.scale })
  const drag = (move: (p: { x: number; y: number }) => void) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      held.current = true
      e.currentTarget.setPointerCapture?.(e.pointerId)
      onDrag?.(true)
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      if (held.current) move(point(e))
    },
    onPointerUp: () => {
      held.current = false
      onDrag?.(false)
    },
    onPointerCancel: () => {
      held.current = false
      onDrag?.(false)
    },
  })
  const moveTo = (p: { x: number; y: number }): void => {
    const at = sea({ x: Math.max(10, Math.min(width - 10, p.x)), y: Math.max(10, Math.min(height - 10, p.y)) })
    onMove(bearingTo(own, at), rangeTo(own, at))
  }
  const turnTo = (p: { x: number; y: number }): void => {
    if (Math.hypot(p.x - b.x, p.y - b.y) > 12) onTurn(norm360(Math.round((Math.atan2(p.x - b.x, b.y - p.y) * 180) / Math.PI)))
  }
  const [bearing, range] = [bearingTo(own, other), rangeTo(own, other)]
  const moveKey = (e: KeyboardEvent): void => {
    const step = ({ ArrowRight: [2, 0], ArrowLeft: [-2, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] } as Record<string, [turn: number, far: number]>)[e.key]
    if (!step) return
    e.preventDefault()
    onMove(norm360(bearing + step[0]), range + step[1])
  }
  const turnKey = (e: KeyboardEvent): void => {
    const turn = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]
    if (!turn) return
    e.preventDefault()
    onTurn(norm360(other.course + turn))
  }
  return (
    <>
      <svg width={width} height={height} className="pointer-events-none absolute inset-0" aria-hidden>
        <circle cx={b.x} cy={b.y} r={28} fill="none" stroke="var(--color-ship-other)" strokeWidth={1.5} strokeDasharray="3 5" />
        <line x1={b.x + Math.sin(r) * 28} y1={b.y - Math.cos(r) * 28} x2={knob.x} y2={knob.y} stroke="var(--color-ship-other)" strokeWidth={2} />
        <circle cx={knob.x} cy={knob.y} r={11} fill="var(--color-surface)" stroke="var(--color-ship-other)" strokeWidth={3} />
      </svg>
      <button type="button" aria-label={handles.move} {...drag(moveTo)} onKeyDown={moveKey} className="absolute size-14 -translate-1/2 cursor-grab touch-none rounded-pill active:cursor-grabbing" style={{ left: b.x, top: b.y }} data-testid="chart-move" />
      <button type="button" aria-label={handles.turn} {...drag(turnTo)} onKeyDown={turnKey} className="absolute size-12 -translate-1/2 cursor-grab touch-none rounded-pill active:cursor-grabbing" style={{ left: knob.x, top: knob.y }} data-testid="chart-turn" />
    </>
  )
}
