import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react'

import { useReducedMotion } from '@/design/motion'
import { cn } from '@/design/cn'
import { type Run, bearingTo, fogSector, norm360, rangeTo, sampleAt } from '@/domain/colregs/encounter'
import { norm180 } from '@/domain/colregs/vessels'

import { planPath } from './hulls'
import { polar, wedge } from './polar'

/** Miles from the middle to the edge of the scope. */
const RANGE = 6
const EDGE = 150
const PLAN = planPath('cargo')
/** Seconds of one turn of the sweep while it plays. */
const SWEEP_SECONDS = 2.4

export interface RadarScopeProps {
  run: Run
  at: number
  /** Minutes a second at which it plays; the sweep turns with it. */
  rate: number
  playing: boolean
  label: string
  words: { avoid: string; forward: string; abaft: string; handle: string }
  /** False: the parts of the Rule and the turns are left out, so that the picture asks and does not answer. */
  answer?: boolean
  /** With it the contact can be pulled round the own ship while the run stands at its start. */
  onBearing?: (bearing: number) => void
  className?: string
}

/**
 * A radar picture, north up, the own ship in the middle: a contact on a steady bearing runs straight at her. At the
 * start the picture shows the two parts of Rule 19(d) and the turn to avoid.
 */
export function RadarScope({ run, at, rate, playing, label, words, answer = true, onBearing, className }: RadarScopeProps) {
  const id = useId()
  const reduced = useReducedMotion() === true
  const svg = useRef<SVGSVGElement>(null)
  const own = sampleAt(run.own, at)
  const relative = (t: number): { x: number; y: number } => {
    const [a, b] = [sampleAt(run.own, t), sampleAt(run.other, t)]
    return { x: ((b.x - a.x) / RANGE) * EDGE, y: (-(b.y - a.y) / RANGE) * EDGE }
  }
  const contact = relative(at)
  const plots = Array.from({ length: Math.floor(at) + 1 }, (_, i) => relative(i))
  const still = at === 0
  const bearing = norm180(bearingTo(run.own[0]!, run.other[0]!) - run.own[0]!.course)
  const sector = fogSector(bearing)
  const near = Math.min(rangeTo(own, sampleAt(run.other, at)), RANGE)
  const sweep = playing && !reduced ? ((at / rate / SWEEP_SECONDS) * 360) % 360 : null

  const pull = (e: PointerEvent<Element>): void => {
    const box = svg.current?.getBoundingClientRect()
    if (!box) return
    const [x, y] = [e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2]
    if (Math.hypot(x, y) > 10) onBearing?.(norm180(Math.round((Math.atan2(x, -y) * 180) / Math.PI)))
  }
  const onKeyDown = (e: KeyboardEvent): void => {
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]
    if (!step) return
    e.preventDefault()
    onBearing?.(norm180(bearing + step))
  }
  // The side to which she should not turn; right astern either side is open.
  const avoid = sector === 'forward' || sector === 'portAft' ? -1 : sector === 'starboardAft' ? 1 : 0
  const arrow = (dir: number): string => `M0 -30 C0 -52 ${dir * 14} -60 ${dir * 38} -60`

  return (
    <svg ref={svg} viewBox="-178 -178 356 356" className={cn('block aspect-square w-full select-none', className)} role={onBearing ? 'group' : 'img'} aria-label={label} data-testid="radar" data-sector={answer ? sector : undefined}>
      <defs>
        <radialGradient id={`${id}-face`}>
          <stop offset="0" stopColor="var(--color-night-low)" />
          <stop offset="1" stopColor="var(--color-night)" />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <circle r={EDGE} />
        </clipPath>
      </defs>
      <circle r={EDGE} fill={`url(#${id}-face)`} />
      <g clipPath={`url(#${id}-clip)`}>
        {still && answer ? (
          <g>
            <path d={wedge([-90, 90], EDGE)} fill="var(--color-radar-echo)" opacity={sector === 'forward' ? 0.2 : 0.05} className="transition-opacity duration-(--duration-3) ease-out" />
            <path d={wedge([90, 270], EDGE)} fill="var(--color-radar-echo)" opacity={sector === 'forward' ? 0.05 : 0.2} className="transition-opacity duration-(--duration-3) ease-out" />
            <line x1={-EDGE} x2={EDGE} y1={0} y2={0} stroke="var(--color-radar-echo)" strokeWidth={1} strokeDasharray="4 5" opacity={0.8} />
          </g>
        ) : null}
        <g fill="none" stroke="var(--color-radar-ring)" strokeWidth={1}>
          {[1, 2, 3].map((n) => (
            <circle key={n} r={(EDGE / 3) * n} />
          ))}
        </g>
        {sweep !== null ? (
          <g transform={`rotate(${sweep.toFixed(1)})`}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={wedge([-(i + 1) * 9, -i * 9], EDGE)} fill="var(--color-radar-echo)" opacity={0.2 - i * 0.033} />
            ))}
            <line y2={-EDGE} stroke="var(--color-radar-echo)" strokeWidth={1.5} />
          </g>
        ) : null}
        <line x1={0} y1={0} {...Object.fromEntries(polar(own.course, EDGE).split(' ').map((v, i) => [i === 0 ? 'x2' : 'y2', v]))} stroke="var(--color-night-ink)" strokeWidth={1.2} />
        {still ? <line x1={contact.x} y1={contact.y} x2={0} y2={0} stroke="var(--color-radar-echo)" strokeWidth={1.5} strokeDasharray="2 5" /> : null}
        {/* Her plots, one a minute: the older, the fainter. */}
        {plots.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={2.4} fill="var(--color-radar-echo)" opacity={Math.max(0.18, 0.8 - (plots.length - 1 - i) * 0.07)} />
        ))}
        <ellipse cx={contact.x} cy={contact.y} rx={8.5} ry={4.6} transform={`rotate(${norm360(bearingTo(own, sampleAt(run.other, at)))} ${contact.x} ${contact.y})`} fill="var(--color-radar-echo)" />
      </g>
      <g stroke="var(--color-night-ink)" strokeWidth={1}>
        {Array.from({ length: 36 }, (_, i) => (
          <line key={i} y1={-EDGE} y2={-EDGE - (i % 3 === 0 ? 6 : 3)} transform={`rotate(${i * 10})`} opacity={i % 3 === 0 ? 1 : 0.6} />
        ))}
      </g>
      <g className="numerals fill-night-ink" fontSize={9.5} textAnchor="middle">
        {Array.from({ length: 12 }, (_, i) => {
          const [x, y] = polar(i * 30, 166).split(' ')
          return (
            <text key={i} x={x} y={y} dy="0.35em">
              {String(i * 30).padStart(3, '0')}
            </text>
          )
        })}
      </g>
      {still && answer ? (
        <g>
          <g className="fill-night-ink" fontSize={11} textAnchor="middle" stroke="var(--color-night)" strokeWidth={5} strokeLinejoin="round" paintOrder="stroke">
            <text y={-100}>{words.forward}</text>
            <text y={108}>{words.abaft}</text>
          </g>
          <g fill="none" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            {([-1, 1] as const).map((dir) => {
              const bad = dir === avoid
              return (
                <g key={dir} stroke={bad ? 'var(--color-light-yellow)' : 'var(--color-light-green)'} data-turn={dir < 0 ? 'port' : 'starboard'} data-avoid={bad}>
                  <path d={arrow(dir)} strokeDasharray={bad ? '3 6' : undefined} />
                  <path d={`M${dir * 31} -67 L${dir * 39} -60 L${dir * 31} -53`} />
                  {bad ? <path d={`M${dir * 9} -61 l12 12 m0 -12 l-12 12`} strokeWidth={2.6} /> : null}
                </g>
              )
            })}
          </g>
          {avoid !== 0 ? (
            <text x={avoid * 46} y={-56} textAnchor={avoid < 0 ? 'end' : 'start'} fontSize={11.5} className="fill-light-yellow font-strong">
              {words.avoid}
            </text>
          ) : null}
        </g>
      ) : null}
      <g transform={`rotate(${own.course.toFixed(2)})`}>
        <path d={PLAN} transform="scale(0.5 0.34)" fill="var(--color-light-white)" />
      </g>
      {run.collision && at >= run.end ? <circle r={20} fill="none" stroke="var(--color-light-red)" strokeWidth={4} data-testid="radar-collision" /> : null}
      {still && onBearing ? (
        <g
          transform={`translate(${contact.x.toFixed(1)} ${contact.y.toFixed(1)})`}
          role="slider"
          tabIndex={0}
          aria-label={words.handle}
          aria-valuemin={-180}
          aria-valuemax={180}
          aria-valuenow={Math.round(bearing)}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => e.currentTarget.setPointerCapture?.(e.pointerId)}
          onPointerMove={(e) => (e.currentTarget.hasPointerCapture?.(e.pointerId) ? pull(e) : undefined)}
          className="cursor-grab touch-none active:cursor-grabbing"
          data-testid="radar-contact"
          data-range={near.toFixed(1)}
        >
          <circle r={27} fill="transparent" />
          <circle r={16} fill="none" stroke="var(--color-light-white)" strokeWidth={1.4} strokeDasharray="3 4" />
        </g>
      ) : null}
    </svg>
  )
}
