import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { Check, ICON_SIZES } from '@/design/icons'

import { STEPS, type StepId } from './model'

export interface StepsListProps {
  current: number
  /** Highest step reached; steps up to here can be opened. */
  furthest: number
  names: readonly string[]
  onSelect: (step: StepId) => void
}

/**
 * The steps as a vertical list (medium and wider): done steps carry a Check, the current one the
 * selection fill (+ Night edge) and aria-current="step"; steps already reached are buttons.
 */
export function StepsList({ current, furthest, names, onSelect }: StepsListProps) {
  const { t } = useTranslation('onboarding')
  return (
    <div className="flex flex-col gap-3 px-3 py-6">
      <p className="px-3 text-label font-strong text-text">{t('stepOf', { current: current + 1, total: STEPS.length })}</p>
      <ol className="m-0 flex list-none flex-col gap-1 p-0" data-testid="onboarding-steps-list">
        {STEPS.map((id, index) => {
          const active = index === current
          const done = !active && index < Math.max(current, furthest)
          const reachable = index <= furthest && !active
          const mark = (
            <span
              aria-hidden
              className={cn(
                'numerals inline-flex size-8 shrink-0 items-center justify-center rounded-pill border-2 text-label',
                active ? 'border-accent bg-accent-muted text-accent-text' : done ? 'border-accent bg-accent text-on-accent' : 'border-border-strong bg-surface text-text',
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
