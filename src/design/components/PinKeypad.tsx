import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { Delete, ICON_SIZES, ICON_STROKE } from '../icons'

export interface PinKeypadProps {
  onDigit: (digit: string) => void
  onBackspace: () => void
  /** Biometric slot (bottom-left): pass a button, e.g. an IconButton with Fingerprint and its label. */
  biometric?: ReactNode
  /** Accessible name of the backspace key; defaults to common actions.delete. */
  backspaceLabel?: string
  /** Accessible name of the pad ("PIN keypad"). */
  label?: string
  disabled?: boolean
  className?: string
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

// Raised keys with a 1 dp edge; a press cuts to the inset well instantly. No transition and no scale on
// key presses (craft rule A6): the pad is frequent, fast input. Night: the `border-strong` frame and the
// `state-pressed` fill. Disabled keys are flat.
const KEY =
  'inline-flex h-14 min-w-14 cursor-pointer items-center justify-center rounded-key border border-edge bg-surface-raised text-text shadow-(--shadow-soft-raised-1) select-none hover:bg-state-hover active:bg-surface-inset active:shadow-(--shadow-soft-pressed) night:border-border-strong night:active:bg-state-pressed disabled:cursor-not-allowed disabled:border-border disabled:bg-disabled-bg disabled:text-disabled-fg disabled:shadow-none'

/** PIN pad: 3 columns, 56 dp keys, gap 8; 1-9, then biometric slot, 0, backspace. selectionChanged haptic on press. */
export function PinKeypad({ onDigit, onBackspace, biometric, backspaceLabel, label, disabled = false, className }: PinKeypadProps) {
  const { t } = useTranslation('common')
  const press = (fn: () => void) => () => {
    if (disabled) return
    void haptics.selection()
    fn()
  }
  const digitKey = (digit: string) => (
    <button key={digit} type="button" disabled={disabled} onClick={press(() => onDigit(digit))} className={cn(KEY, 'numerals text-numeral-m')}>
      {digit}
    </button>
  )
  return (
    <div role="group" aria-label={label} className={cn('grid w-full max-w-80 grid-cols-3 gap-2', className)}>
      {DIGITS.map(digitKey)}
      <div className="flex items-center justify-center">{biometric}</div>
      {digitKey('0')}
      <button type="button" disabled={disabled} aria-label={backspaceLabel ?? t('actions.delete')} onClick={press(onBackspace)} className={KEY}>
        <Delete aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
      </button>
    </div>
  )
}

export interface PinDotsProps {
  length: number
  max: number
  /** Accessible text, e.g. "2 of 6 digits entered". */
  label: string
  error?: boolean
  className?: string
}

/** Entered-digit marks for a PIN (filled = entered). Shape, not colour, carries the count. */
export function PinDots({ length, max, label, error = false, className }: PinDotsProps) {
  return (
    <div role="img" aria-label={label} className={cn('flex items-center justify-center gap-3', className)}>
      {Array.from({ length: max }, (_, index) => (
        <span
          key={index}
          aria-hidden
          className={cn(
            'size-4 rounded-pill border-2',
            error ? 'border-status-overdue-border' : 'border-border-strong',
            index < length && (error ? 'bg-status-overdue-fg' : 'border-accent bg-accent'),
          )}
        />
      ))}
    </div>
  )
}
