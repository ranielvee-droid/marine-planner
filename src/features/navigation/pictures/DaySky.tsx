import { useId } from 'react'

import type { MoonPhase, SunMoonDay } from '@/lib/astro'

import { line, sampleAt } from './geometry'

const [W, H, LEFT, TOP, BASE] = [360, 212, 8, 10, 184]
const PLOT = W - 2 * LEFT
const x = (minutes: number): number => LEFT + (minutes / 1440) * PLOT
const y = (alt: number): number => TOP + ((90 - alt) / 180) * (BASE - TOP)

const sky = (sun: number): string => (sun > -0.83 ? 'fill-sky-high' : sun > -6 ? 'fill-sea-far' : sun > -12 ? 'fill-night-low' : 'fill-night')

/** The 24 hours as a sky: day, the twilights and night behind the paths of the Sun and the Moon. */
export function DaySky({ day, at, label }: { day: SunMoonDay; at: number; label: string }) {
  const id = useId()
  // One rectangle per run of the same sky.
  const runs: { from: number; to: number; tone: string }[] = []
  for (const c of day.curve) {
    const tone = sky(c.sun)
    const last = runs[runs.length - 1]
    if (last?.tone === tone) last.to = c.minutes
    else {
      if (last) last.to = c.minutes
      runs.push({ from: c.minutes, to: c.minutes, tone })
    }
  }
  const path = (key: 'sun' | 'moon'): string => line(day.curve.map((c) => [x(c.minutes), y(c[key])] as const))
  const [sun, moon] = [sampleAt(day.curve, at, 'sun'), sampleAt(day.curve, at, 'moon')]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block w-full font-ui" data-testid="day-sky">
      <clipPath id={id}>
        <rect x={LEFT} y={TOP} width={PLOT} height={BASE - TOP} rx={12} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {runs.map((r) => (
          <rect key={r.from} x={x(r.from)} y={TOP} width={x(r.to) - x(r.from) + 0.5} height={BASE - TOP} className={r.tone} />
        ))}
        <rect x={LEFT} y={y(0)} width={PLOT} height={BASE - y(0)} className="fill-night-sea" opacity={0.45} />
        <line x1={LEFT} x2={W - LEFT} y1={y(0)} y2={y(0)} className="stroke-foam" strokeWidth={1.5} />
        <path d={path('moon')} className="fill-none stroke-night" strokeWidth={4} opacity={0.35} />
        <path d={path('moon')} className="fill-none stroke-foam" strokeWidth={2} strokeDasharray="5 4" />
        <path d={path('sun')} className="fill-none stroke-night" strokeWidth={5} opacity={0.4} />
        <path d={path('sun')} className="fill-none stroke-light-yellow" strokeWidth={2.5} />
        <line x1={x(at)} x2={x(at)} y1={TOP} y2={BASE} className="stroke-foam" strokeWidth={1.5} opacity={0.8} />
        <circle cx={x(at)} cy={y(moon)} r={6.5} className="fill-foam stroke-night" strokeWidth={1.5} />
        <circle cx={x(at)} cy={y(sun)} r={9} className="fill-light-yellow stroke-night" strokeWidth={1.5} />
      </g>
      {[0, 6, 12, 18, 24].map((h) => (
        <text key={h} x={x(h * 60)} y={202} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} fontSize={12} className="fill-text-muted font-numeral">
          {String(h).padStart(2, '0')}:00
        </text>
      ))}
    </svg>
  )
}

/** The Moon's disc as it stands in the sky, the lit side turned for the hemisphere. */
export function MoonDisc({ phase, south, label, className }: { phase: MoonPhase; south: boolean; label: string; className?: string }) {
  const r = 42
  const waxing = phase.elongation < 180
  // The terminator is half an ellipse, bulging into the dark side after the quarter.
  const rx = Math.abs(1 - 2 * phase.illuminated) * r
  const sweep = phase.illuminated > 0.5 ? 1 : 0
  const lit = `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${sweep} 0 ${-r}Z`
  return (
    <svg viewBox="-50 -50 100 100" role="img" aria-label={label} className={className} data-testid="moon-disc">
      <circle r={48} className="fill-night" />
      <circle r={r} className="fill-night-low" />
      <path d={lit} transform={waxing === south ? 'scale(-1 1)' : undefined} className="fill-sky-low" />
    </svg>
  )
}
