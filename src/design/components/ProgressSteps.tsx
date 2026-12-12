import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { Check, ICON_SIZES } from '../icons'

export interface ProgressStepsProps extends Omit<HTMLAttributes<HTMLOListElement>, 'children'> {
  /** Translated step names, in order. */
  steps: readonly string[]
  /** Zero-based index of the current step. */
  current: number
  /** Accessible name of the list ("Setup steps"). */
  label: string
  /** compact: numbered marks with only the current step named (phone); full: every name visible. */
  variant?: 'compact' | 'full'
}

/** Onboarding stepper. Done steps show Check, the current step has aria-current="step". */
export function ProgressSteps({ steps, current, label, variant = 'full', className, ...rest }: ProgressStepsProps) {
  const mark = (index: number) => {
    const done = index < current
    const active = index === current
    return (
      <span
        className={cn(
          'numerals relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-pill border-2 text-label',
          done && 'border-accent bg-accent text-on-accent',
          active && 'border-accent bg-accent-muted text-accent-text',
          !done && !active && 'border-border-strong bg-surface text-text-muted',
        )}
      >
        {done ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={3} /> : index + 1}
      </span>
    )
  }
  if (variant === 'compact') {
    return (
      <ol aria-label={label} className={cn('m-0 flex list-none items-center gap-2 p-0', className)} {...rest}>
        {steps.map((step, index) => {
          const active = index === current
          return (
            <li key={step} aria-current={active ? 'step' : undefined} className={cn('flex min-w-0 items-center gap-2', active && 'flex-1')}>
              {mark(index)}
              <span className={cn('min-w-0 break-words text-label', active ? 'font-strong text-text' : 'sr-only')}>{step}</span>
              {active && index < steps.length - 1 ? <span aria-hidden className="h-0.5 min-w-3 flex-1 rounded-pill bg-divider" /> : null}
            </li>
          )
        })}
      </ol>
    )
  }
  return (
    <ol aria-label={label} className={cn('m-0 grid list-none p-0', className)} style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} {...rest}>
      {steps.map((step, index) => {
        const active = index === current
        return (
          <li key={step} aria-current={active ? 'step' : undefined} className="relative flex min-w-0 flex-col items-center gap-1 px-1 text-center">
            {index < steps.length - 1 ? (
              <span
                aria-hidden
                className={cn('absolute top-4 left-[calc(50%+1.25rem)] h-0.5 w-[calc(100%-2.5rem)] -translate-y-1/2 rounded-pill', index < current ? 'bg-accent' : 'bg-divider')}
              />
            ) : null}
            {mark(index)}
            <span className={cn('max-w-full text-label break-words hyphens-none', active ? 'font-strong text-text' : 'text-text-muted')}>{step}</span>
          </li>
        )
      })}
    </ol>
  )
}
