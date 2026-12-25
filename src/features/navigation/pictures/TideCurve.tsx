import { useId } from 'react'

import { clock, cosineHeight, type TideResult } from '@/lib/bridge/tide'

import { line } from './geometry'

const [W, H, L, R, TOP, BASE] = [360, 232, 12, 12, 30, 190]

/** The curve between the two tides, the twelfths under it, and a boat riding at the moment shown. */
export function TideCurve({ result, at, wanted, label, unit }: { result: TideResult; at: number; wanted: number | null; label: string; unit: string }) {
  const id = useId()
  const { first, second } = result
  const [lo, hi] = [Math.min(first.height, second.height), Math.max(first.height, second.height)]
  const x = (t: number): number => L + ((t - first.minutes) / result.duration) * (W - L - R)
  const y = (h: number): number => BASE - 28 - ((h - lo) / (hi - lo)) * (BASE - 28 - TOP - 20)
  const curve = Array.from({ length: 61 }, (_, i) => {
    const t = first.minutes + (result.duration * i) / 60
    return [x(t), y(cosineHeight(first, second, t))] as const
  })
  const h = cosineHeight(first, second, at)
  const [bx, by] = [x(at), y(h)]
  const boat = Math.max(22, Math.min(W - 22, bx))
  const reached = result.reached
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block w-full font-ui" data-testid="tide-curve">
      <clipPath id={id}>
        <rect width={W} height={BASE} rx={14} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width={W} height={BASE} className="fill-sky-low" />
        <path d={`${line(curve)}L${W} ${curve[60]![1]}V${BASE}H0V${curve[0]![1]}H${L}Z`} className="fill-chart-shoal" />
        <rect y={by} width={W} height={BASE - by} className="fill-sea-far" opacity={0.45} />
        {[1, 2, 3, 4, 5].map((i) => (
          <line key={i} x1={x(first.minutes + (result.duration * i) / 6)} x2={x(first.minutes + (result.duration * i) / 6)} y1={TOP} y2={BASE} className="stroke-chart-line" strokeWidth={1} strokeDasharray="3 4" />
        ))}
        <path d={line(curve)} className="fill-none stroke-accent" strokeWidth={3} />
        <line x1={0} x2={W} y1={by} y2={by} className="stroke-sea-near" strokeWidth={1.5} />
        <path d="M-17 -7H17L12 4H-12ZM3 -7V-16H11V-7Z" transform={`translate(${boat} ${by})`} className="fill-ship-hull" />
      </g>
      {result.at ? (
        <g>
          <line x1={x(result.at.minutes)} x2={x(result.at.minutes)} y1={y(result.at.cosine)} y2={BASE} className="stroke-text" strokeWidth={1.5} strokeDasharray="6 4" />
          <circle cx={x(result.at.minutes)} cy={y(result.at.cosine)} r={5.5} className="fill-accent stroke-surface" strokeWidth={2} />
        </g>
      ) : null}
      {wanted !== null && wanted > lo && wanted < hi ? <line x1={0} x2={W} y1={y(wanted)} y2={y(wanted)} className="stroke-text" strokeWidth={1.5} strokeDasharray="6 4" /> : null}
      {reached !== null && wanted !== null ? <circle cx={x(reached)} cy={y(wanted)} r={5} className="fill-surface stroke-text" strokeWidth={2} /> : null}
      <text x={Math.max(40, Math.min(W - 40, bx))} y={18} textAnchor="middle" fontSize={14} className="fill-text font-numeral font-strong">
        {h.toFixed(2)} {unit}
      </text>
      {['1', '2', '3', '3', '2', '1'].map((n, i) => (
        <text key={i} x={x(first.minutes + (result.duration * (i + 0.5)) / 6)} y={BASE - 8} textAnchor="middle" fontSize={12} className="fill-text font-numeral">
          {n}
        </text>
      ))}
      <text x={2} y={208} fontSize={12} className="fill-text font-numeral">
        {clock(first.minutes)}
      </text>
      <text x={2} y={225} fontSize={12} className="fill-text-muted font-numeral">
        {first.height.toFixed(1)} {unit}
      </text>
      <text x={W - 2} y={208} textAnchor="end" fontSize={12} className="fill-text font-numeral">
        {clock(second.minutes)}
      </text>
      <text x={W - 2} y={225} textAnchor="end" fontSize={12} className="fill-text-muted font-numeral">
        {second.height.toFixed(1)} {unit}
      </text>
    </svg>
  )
}
