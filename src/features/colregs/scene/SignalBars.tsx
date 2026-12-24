import { cn } from '@/design/cn'
import { type SoundSignal, signalSeconds, timeline } from '@/domain/colregs/signals'

export interface SignalBarsProps {
  signal: Pick<SoundSignal, 'sounds' | 'gap'>
  /** Seconds into the signal: what has sounded is filled. Leave it out for a still picture. */
  at?: number
  /** Seconds across the full width, so that signals in a list share one scale. */
  span?: number
  height?: number
  /** In the middle of its box, not at its start. */
  centred?: boolean
  className?: string
}

const UNIT = 20

/**
 * A sound signal as it runs in time: a short blast is a dot, a prolonged one a long bar, a bell a row of quick strokes,
 * a gong a row of rings. The words beside it say the same.
 */
export function SignalBars({ signal, at, span, height = 24, centred = false, className }: SignalBarsProps) {
  const total = span ?? signalSeconds(signal)
  const sounds = timeline(signal)
  const filled = (from: number, to: number): number => (at === undefined ? 1 : Math.max(0, Math.min(1, (at - from) / (to - from))))
  const mid = height / 2
  const thick = height * 0.42
  return (
    <svg aria-hidden viewBox={`0 0 ${(total * UNIT).toFixed(0)} ${height}`} preserveAspectRatio={centred ? 'xMidYMid meet' : 'xMinYMid meet'} className={cn('block h-6 max-w-full text-accent', className)}>
      {sounds.map((s, i) => {
        const [x, w] = [s.start * UNIT, s.seconds * UNIT]
        const part = filled(s.start, s.start + s.seconds)
        if (s.kind === 'bell' || s.kind === 'gong') {
          const count = s.kind === 'bell' ? 13 : 8
          return (
            <g key={i}>
              {Array.from({ length: count }, (_, n) => {
                const cx = x + ((n + 0.5) / count) * w
                const on = part >= (n + 0.5) / count
                return s.kind === 'bell' ? (
                  <line key={n} x1={cx} x2={cx} y1={mid - thick / 2} y2={mid + thick / 2} stroke="currentColor" strokeWidth={3} strokeLinecap="round" opacity={on ? 1 : 0.28} />
                ) : (
                  <circle key={n} cx={cx} cy={mid} r={thick / 2.4} fill="none" stroke="currentColor" strokeWidth={2.4} opacity={on ? 1 : 0.28} />
                )
              })}
            </g>
          )
        }
        if (s.kind === 'stroke') return <line key={i} x1={x + 4} x2={x + 4} y1={mid - thick} y2={mid + thick} stroke="currentColor" strokeWidth={4} strokeLinecap="round" opacity={part > 0 ? 1 : 0.28} />
        return (
          <g key={i}>
            <rect x={x} y={mid - thick / 2} width={w} height={thick} rx={thick / 2} fill="currentColor" opacity={0.28} />
            {part > 0 ? <rect x={x} y={mid - thick / 2} width={Math.max(thick, w * part)} height={thick} rx={thick / 2} fill="currentColor" /> : null}
          </g>
        )
      })}
    </svg>
  )
}
