import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../cn'
import { useChangeCount, useRichMotion } from '../motionTier'
import { Figures } from './Figures'
import type { StatusTone } from './styles'

export interface ProgressBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** 0..max; omit for indeterminate. */
  value?: number
  max?: number
  /** Accessible name ("Backup progress"). */
  label: string
  /**
   * The label beside the bar ("68 %", "17 of 25", "Writing file…"); always shown. A string gets the mono
   * rule automatically: only its figures take the numeral face, the words stay in the UI face. A node is
   * rendered as given (wrap figures in `<Figures>` or a `numerals` span); then pass `ariaValueText`.
   */
  valueText: ReactNode
  /** Spoken value (aria-valuetext). Defaults to `valueText` when that is a string. */
  ariaValueText?: string
  /** Status meters use the status solid (Day and Dark); Night always uses the dimmed progress fill. */
  tone?: 'accent' | Exclude<StatusTone, 'neutral' | 'info'>
}

// Night rule 5: the overdue placard is the brightest area on screen, so in Night every meter uses
// progress-fill (night-400), one tier below it, whatever its tone. The value text carries the meaning.
const FILL: Record<NonNullable<ProgressBarProps['tone']>, string> = {
  accent: 'bg-progress-fill',
  ok: 'bg-status-ok-solid night:bg-progress-fill',
  due: 'bg-status-due-solid night:bg-progress-fill',
  overdue: 'bg-status-overdue-solid night:bg-progress-fill',
}

/**
 * Custom progress bar (native <progress> is banned): 8 dp progress-track, progress-fill, value text whose
 * figures are mono (the words are not).
 * The fill is full width and scaled on X from the left (compositor-only), not a width transition.
 */
export function ProgressBar({ value, max = 100, label, valueText, ariaValueText, tone = 'accent', className, ...rest }: ProgressBarProps) {
  const determinate = typeof value === 'number'
  const pct = determinate ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  // Rich tier: a new step label on an indeterminate bar ("Reading…" → "Saving…") rises in. A
  // determinate figure is not animated: the fill already moves, and a tick per update would jitter.
  const rich = useRichMotion()
  const steps = useChangeCount(typeof valueText === 'string' ? valueText : null)
  const swap = rich && !determinate && steps > 0
  return (
    <div className={cn('flex items-center gap-3', className)} {...rest}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={determinate ? 0 : undefined}
        aria-valuemax={determinate ? max : undefined}
        aria-valuenow={determinate ? value : undefined}
        aria-valuetext={ariaValueText ?? (typeof valueText === 'string' ? valueText : undefined)}
        className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-pill bg-progress-track"
      >
        {determinate ? (
          <div
            data-testid="progress-fill"
            className={cn('h-full w-full origin-left transition-transform duration-(--duration-3) ease-out', FILL[tone])}
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        ) : (
          <div className={cn('progress-indeterminate absolute inset-y-0 left-0 w-2/5 rounded-pill', FILL[tone])} />
        )}
      </div>
      <span key={swap ? steps : undefined} data-testid="progress-value" className={cn('shrink-0 text-label text-text', swap && 'motion-text-in')}>
        {typeof valueText === 'string' ? <Figures text={valueText} /> : valueText}
      </span>
    </div>
  )
}
