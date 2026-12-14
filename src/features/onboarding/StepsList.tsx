import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { Check, ICON_SIZES } from '@/design/icons'

import { STEPS, type StepId } from './model'

export interface StepsListProps {
  current: number
  /** Highest step reached in this run; only the steps before it are done. */
  furthest: number
  /** Steps up to here can be opened (default `furthest`; preview opens every step). */
  openUpTo?: number
  names: readonly string[]
  onSelect: (step: StepId) => void
}

/**
 * The steps as a vertical list (medium and wider): done steps carry a Check, the current one the
 * selection fill (+ Night edge) and aria-current="step"; steps already reached are buttons.
 * In Night a done step is a hairline ring with a stroked check in text-muted, not a solid red
 * disc: seven lit discs would be the brightest thing on a dark-adapted screen (Night rule 3).
 */
export function StepsList({ current, furthest, openUpTo = furthest, names, onSelect }: StepsListProps) {
  const { t } = useTranslation('onboarding')
  return (
    <div className="flex flex-col gap-3 px-3 py-6">
      <p className="px-3 text-label font-strong text-text">{t('stepOf', { current: current + 1, total: STEPS.length })}</p>
      <ol className="m-0 flex list-none flex-col gap-1 p-0" data-testid="onboarding-steps-list">
        {STEPS.map((id, index) => {
          const active = index === current
          const done = !active && index < furthest
          const reachable = index <= Math.max(furthest, openUpTo) && !active
          const mark = (
            <span
              aria-hidden
              className={cn(
                'numerals inline-flex size-8 shrink-0 items-center justify-center rounded-pill border-2 text-label',
                active ? 'border-accent bg-accent-muted text-accent-text' : done
                    ? 'border-accent bg-accent text-on-accent night:border night:border-border-strong night:bg-transparent night:text-text-muted'
                    : 'border-border-strong bg-surface text-text',
              )}
            >
              {done ? <Check size={ICON_SIZES.sm} strokeWidth={3} /> : index + 1}
            </span>
          )
          const label = <span className={cn('min-w-0 flex-1 text-body text-left', active ? 'font-strong text-accent-text' : 'text-text')}>{names[index]}</span>
          const rowClass = 'flex min-h-14 w-full items-center gap-3 rounded-button px-3'
          return (
            <li key={id} aria-current={active ? 'step' : undefined}>
              {reachable ? (
                <button type="button" onClick={() => onSelect(id)} className={cn(rowClass, 'cursor-pointer hover:bg-state-hover active:bg-state-pressed')}>
                  {mark}
                  {label}
                </button>
              ) : (
                <div className={cn(rowClass, active && 'bg-selection night:ring-2 night:ring-selection-edge night:ring-inset')}>
                  {mark}
                  {label}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export interface StepDotsProps {
  current: number
  /** Highest step reached in this run; only the steps before it are done. */
  furthest: number
  names: readonly string[]
  /** Accessible name of the list ("Setup steps"). */
  label: string
}

/**
 * Phone progress row: one small mark per step, so the row stays a single compact line. Done steps
 * are filled dots, the current step a short accent bar, steps ahead hollow rings: shape carries
 * the state, colour only repeats it. The step names stay in the list for screen readers; the line
 * above the row names the current step for everyone.
 */
export function StepDots({ current, furthest, names, label }: StepDotsProps) {
  return (
    <ol aria-label={label} className="m-0 flex list-none items-center gap-2 p-0" data-testid="onboarding-step-dots">
      {names.map((name, index) => {
        const active = index === current
        const done = !active && index < furthest
        return (
          <li key={STEPS[index] ?? index} aria-current={active ? 'step' : undefined} className="flex items-center">
            <span
              aria-hidden
              className={cn(
                // No width transition: frequent UI, and width is never animated (craft rules A7, A20).
                'block h-2 rounded-pill',
                active ? 'w-6 bg-accent' : 'w-2',
                done && 'bg-text-muted',
                !active && !done && 'border border-border-strong',
              )}
            />
            <span className="sr-only">{name}</span>
          </li>
        )
      })}
    </ol>
  )
}
