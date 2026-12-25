import { useId } from 'react'

import { playEnd, vec, type CpaResult, type Motion, type Vec } from '@/lib/bridge/cpa'

import { line } from './geometry'

const EDGE = 150
const NICE = [0.3, 0.75, 1.5, 3, 4.5, 6, 9, 12, 15, 18, 24, 36, 48, 72, 96, 150, 240]

export interface RelativePlotProps {
  result: CpaResult
  own: Motion
  trial: (Motion & { after: number }) | null
  interval: number
  /** Minutes from the second plot. */
  at: number
  view: 'relative' | 'true'
  limit: number | null
  words: { label: string; n: string; first: string; second: string; cpa: string; trialCpa: string; ring: (nm: number) => string }
}

const plus = (a: Vec, m: Motion, minutes: number): Vec => {
  const v = vec(m.course, (m.speed * minutes) / 60)
  return { x: a.x + v.x, y: a.y + v.y }
}

/**
 * The plot on the radar. Relative: the own ship stays in the middle, the contact runs down the relative line and the
 * CPA is the short line square to it. True: both ships sail their own courses over the sea.
 */
export function RelativePlot({ result, own, trial, interval, at, view, limit, words }: RelativePlotProps) {
  const id = useId()
  // The second plot is minute 0; the first is one interval back along the relative line.
  const now = result.at
  const first = plus(now, result.relative, -interval)
  const turned = trial !== null && result.trial !== null && at > trial.after
  const relativeAt = (t: number): Vec => (trial && result.trial && t > trial.after ? plus(result.trial.from, result.trial.relative, t - trial.after) : plus(now, result.relative, t))
  const cpaPoint = vec(result.now.bearing, result.now.range)
  const trialPoint = result.trial ? vec(result.trial.bearing, result.trial.range) : null

  const ownAt = (t: number): Vec => (trial && t > trial.after ? plus(plus({ x: 0, y: 0 }, own, trial.after), trial, t - trial.after) : plus({ x: 0, y: 0 }, own, t))
  const targetAt = (t: number): Vec => plus(now, result.target, t)

  const reach = Math.max(Math.hypot(now.x, now.y), Math.hypot(first.x, first.y), limit ?? 0) * 1.07
  const range = NICE.find((n) => n >= reach) ?? 240
  // True motion: the frame holds both tracks to the end of the playback.
  const end = playEnd(result)
  const box = [ownAt(-interval), ownAt(end), targetAt(-interval), targetAt(end), ...(trial ? [ownAt(trial.after)] : [])]
  const [cx, cy] = [(Math.min(...box.map((p) => p.x)) + Math.max(...box.map((p) => p.x))) / 2, (Math.min(...box.map((p) => p.y)) + Math.max(...box.map((p) => p.y))) / 2]
  const span = Math.max(...box.map((p) => Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy)))) * 1.15 || 1
  const scale = view === 'relative' ? EDGE / range : EDGE / span
  const px = (p: Vec): [number, number] => (view === 'relative' ? [p.x * scale, -p.y * scale] : [(p.x - cx) * scale, -(p.y - cy) * scale])

  const contact = view === 'relative' ? relativeAt(at) : targetAt(at)
  const ship = view === 'relative' ? { x: 0, y: 0 } : ownAt(at)
  const heading = turned ? trial!.course : own.course
  const [kx, ky] = px(contact)
  const [sx, sy] = px(ship)
  const [f, n] = [px(first), px(now)]
  const far = view === 'relative' ? px(plus(now, result.relative, Math.max(end * 2, 60))) : px(targetAt(end))
  const mark = (p: Vec, text: string, key: string, tone: string) => {
    const [ax, ay] = px(p)
    const right = ax > 0
    return (
      <g key={key}>
        <line x1={0} y1={0} x2={ax} y2={ay} className={tone} strokeWidth={2.5} />
        <circle cx={ax} cy={ay} r={4} className="fill-light-white" />
        <text x={ax + (right ? 9 : -9)} y={ay + (ay > 0 ? 16 : -8)} textAnchor={right ? 'start' : 'end'} fontSize={12} className="fill-light-white font-strong">
          {text}
        </text>
      </g>
    )
  }
  const trueTracks = view === 'true'
  // The plots' numbers stand off to the side of the relative line, away from the own ship.
  const side = ((): [number, number] => {
    const [dx, dy] = [n[0] - f[0], n[1] - f[1]]
    const long = Math.hypot(dx, dy) || 1
    const s = (-dy * n[0] + dx * n[1]) / long >= 0 ? 16 : -16
    return [(-dy / long) * s, (dx / long) * s]
  })()
  return (
    <svg viewBox="-178 -178 356 356" role="img" aria-label={words.label} className="block mx-auto aspect-square w-full max-w-104 low:max-w-80 select-none font-ui" data-testid="relative-plot" data-view={view}>
      <clipPath id={`${id}-c`}>{trueTracks ? <rect x={-172} y={-172} width={344} height={344} rx={14} /> : <circle r={EDGE} />}</clipPath>
      {trueTracks ? (
        <rect x={-172} y={-172} width={344} height={344} rx={14} className="fill-night" />
      ) : (
        <>
          <circle r={172} className="fill-night" />
          {[1, 2, 3].map((i) => (
            <circle key={i} r={(EDGE * i) / 3} className="fill-none stroke-radar-ring" strokeWidth={i === 3 ? 2 : 1} />
          ))}
          <text x={0} y={EDGE - 6} textAnchor="middle" fontSize={12} className="fill-night-ink font-numeral">
            {words.ring(range)}
          </text>
          {limit ? <circle r={Math.min(EDGE, limit * scale)} className="fill-none stroke-light-yellow" strokeWidth={1.5} strokeDasharray="3 4" /> : null}
        </>
      )}
      <text x={0} y={-EDGE - 7} textAnchor="middle" fontSize={13} className="fill-night-ink font-strong">
        {words.n}
      </text>
      <g clipPath={`url(#${id}-c)`}>
        {trueTracks ? (
          <>
            <path d={line([ownAt(-interval), ownAt(Math.min(trial?.after ?? end, end)), ownAt(end)].map(px))} className="fill-none stroke-night-ink" strokeWidth={1.5} strokeDasharray="6 5" />
            <path d={line([f, far])} className="fill-none stroke-radar-echo" strokeWidth={1.5} strokeDasharray="6 5" />
            <line x1={sx} y1={sy} x2={kx} y2={ky} className="stroke-light-yellow" strokeWidth={1.5} opacity={0.8} />
          </>
        ) : (
          <>
            <path d={line([f, far])} className="fill-none stroke-radar-echo" strokeWidth={2} strokeDasharray={trial ? '6 5' : undefined} opacity={trial ? 0.6 : 1} />
            {result.trial && result.trial.relative.speed > 0.05 ? <path d={line([px(result.trial.from), px(plus(result.trial.from, result.trial.relative, Math.max(end * 2, 60)))])} className="fill-none stroke-light-yellow" strokeWidth={2.5} /> : null}
            {result.now.minutes !== null ? mark(cpaPoint, words.cpa, 'cpa', 'stroke-radar-echo') : null}
            {trialPoint && result.trial!.minutes !== null ? mark(trialPoint, words.trialCpa, 'trial', 'stroke-light-yellow') : null}
          </>
        )}
        {[
          { p: f, text: words.first },
          { p: n, text: words.second },
        ].map(({ p, text }) =>
          trueTracks ? null : (
            <g key={text}>
              <circle cx={p[0]} cy={p[1]} r={4.5} className="fill-night stroke-radar-echo" strokeWidth={2} />
              <text x={p[0] + side[0]} y={p[1] + side[1] + 4} textAnchor="middle" fontSize={12} className="fill-night-ink font-numeral">
                {text}
              </text>
            </g>
          ),
        )}
        <Hull x={sx} y={sy} heading={heading} className="fill-light-white" />
        <Hull x={kx} y={ky} heading={result.target.course} className="fill-radar-echo" />
      </g>
    </svg>
  )
}

function Hull({ x, y, heading, className }: { x: number; y: number; heading: number; className: string }) {
  return <path d="M0 -12C4 -7 5 -2 5 9H-5C-5 -2 -4 -7 0 -12Z" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${heading.toFixed(1)})`} className={`${className} stroke-night`} strokeWidth={1.5} />
}
