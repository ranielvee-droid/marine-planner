import { useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { Figures } from '@/design/components'
import { cn } from '@/design/cn'
import { Check, CircleCheck, ICON_SIZES, ICON_STROKE, TriangleAlert } from '@/design/icons'

import { EVEN_FIGURES } from './format'

export interface ChoicesProps {
  /** Id of the question's text. */
  labelledBy: string
  choices: readonly string[]
  picked: string | null
  /** The right choice, once the answer is checked; the choices are then fixed. */
  answer?: string
  onPick: (choice: string) => void
  /** After the check a phone keeps only the marked choices, so that the explanation follows at once. */
  fold?: boolean
  className?: string
}

/** The choices as a radiogroup: one tab stop, arrow keys move and choose. After the check, icon and word mark them. */
export function Choices({ labelledBy, choices, picked, answer, onPick, fold = false, className }: ChoicesProps) {
  const checked = answer !== undefined
  const { t } = useTranslation('study')
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const at = picked === null ? -1 : choices.indexOf(picked)
  const onKeyDown = (event: KeyboardEvent): void => {
    if (checked) return
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const from = at >= 0 ? at : refs.current.findIndex((node) => node === document.activeElement)
    const to = (from + step + choices.length) % choices.length
    onPick(choices[to]!)
    refs.current[to]?.focus()
  }
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} onKeyDown={onKeyDown} className={cn('flex flex-col gap-2', className)} data-testid="study-choices">
      {choices.map((choice, i) => {
        const right = checked && choice === answer
        const wrong = checked && choice === picked && !right
        const chosen = !checked && choice === picked
        return (
          <button
            key={choice}
            ref={(node) => {
              refs.current[i] = node
            }}
            type="button"
            role="radio"
            aria-checked={choice === picked}
            aria-disabled={checked || undefined}
            tabIndex={i === Math.max(0, at) ? 0 : -1}
            data-press={checked ? undefined : 'sink'}
            data-mark={right ? 'right' : wrong ? 'wrong' : undefined}
            onClick={() => {
              if (checked) return
              if (choice !== picked) void haptics.selection()
              onPick(choice)
            }}
            className={cn(
              'flex min-h-14 items-center gap-3 rounded-inner border px-4 py-2 text-left text-body-lg transition-colors duration-(--duration-1) ease-out',
              right ? 'border-status-ok-border bg-status-ok-bg text-text' : wrong ? 'border-status-overdue-border bg-status-overdue-bg text-text' : chosen ? 'border-accent bg-accent-muted font-strong text-accent-text' : 'border-outline bg-surface-raised text-text',
              checked ? cn('cursor-default', !right && !wrong && 'text-text-muted') : 'cursor-pointer',
              !checked && !chosen && 'hover:bg-state-hover active:bg-state-pressed',
              fold && checked && !right && !wrong && '[@media(max-width:599px)]:hidden [@media(max-height:499px)]:hidden',
            )}
          >
            <span className={cn('min-w-0 flex-1', EVEN_FIGURES)}>
              <Figures text={choice} />
            </span>
            {right || wrong ? (
              <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-label font-strong', right ? 'text-status-ok-fg' : 'text-status-overdue-fg')}>
                {right ? <CircleCheck aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} /> : <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />}
                {t(right ? 'session.rightAnswer' : 'session.yourAnswer')}
              </span>
            ) : chosen ? (
              <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
