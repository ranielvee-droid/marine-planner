import { motion } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, PinDots, PinKeypad } from '@/design/components'
import { cn } from '@/design/cn'
import { EASINGS, SHAKE_X_PX, useReducedMotion } from '@/design/motion'
import { useRichMotion } from '@/design/motionTier'
import { PIN_MAX_LENGTH } from '@/data/security'

export type PinPanelLayout = 'screen' | 'inline' | 'sheet'

export interface PinPanelProps {
  /** Heading of the prompt; leave out inside a Sheet, whose title already names it. */
  title?: ReactNode
  body?: ReactNode
  /** Decorative mark or icon above the heading. */
  mark?: ReactNode
  pin: string
  /** Status line under the dots (errors, hints, cool-down). Announced politely. */
  message?: ReactNode
  /** Changes on every wrong entry to replay the shake. */
  shakeKey?: number
  /** Dots in the error style (after a wrong PIN or a mismatch). */
  error?: boolean
  onDigit: (digit: string) => void
  onBackspace: () => void
  onSubmit: () => void
  submitLabel: string
  submitting?: boolean
  /** Keys and submit off (cool-down). */
  disabled?: boolean
  /** Bottom-left key of the pad (fingerprint). */
  biometric?: ReactNode
  /** Content under the primary action (secondary actions). */
  footer?: ReactNode
  /** Extra content at the end of the heading column (short landscape: the theme control). */
  aside?: ReactNode
  layout?: PinPanelLayout
  /** Listen to a hardware keyboard (DeX, emulator): digits, Backspace, Enter. */
  captureKeyboard?: boolean
  headingLevel?: 'h1' | 'h2' | 'h3'
  className?: string
  'data-testid'?: string
}

/**
 * Dots grow with the digits typed, from this minimum: four empty slots at rest (the shortest PIN),
 * one more for each digit past four. The row never shows the stored PIN's length in advance.
 */
export const MIN_DOT_SLOTS = 4

const SHAKE = { x: [0, -10, 10, -6, 6, 0] }
/** Tablets (rich tier): the kit's error shake, at most 6 px over 240 ms. Phones keep SHAKE. */
const RICH_SHAKE = { x: [...SHAKE_X_PX] }

/**
 * Panels that listen to the hardware keyboard, oldest first. Only the newest one handles keys:
 * when the app lock covers a settings sheet that also holds a PIN prompt, typed digits and Enter
 * must reach the lock screen only (otherwise one PIN would also confirm the hidden sheet).
 */
const keyboardStack: symbol[] = []

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * The PIN prompt body shared by the lock screen, the Me lock, the set-PIN flow and the settings
 * confirmations. Portrait: one column. Short landscape windows: heading left, pad right.
 */
export function PinPanel({
  title,
  body,
  mark,
  pin,
  message,
  shakeKey = 0,
  error = false,
  onDigit,
  onBackspace,
  onSubmit,
  submitLabel,
  submitting = false,
  disabled = false,
  biometric,
  footer,
  aside,
  layout = 'screen',
  captureKeyboard = true,
  headingLevel = 'h1',
  className,
  'data-testid': testId,
}: PinPanelProps) {
  const { t } = useTranslation('lock')
  const reduced = useReducedMotion()
  const rich = useRichMotion()
  const Heading = headingLevel
  const handlers = useRef({ onDigit, onBackspace, onSubmit, disabled })
  useEffect(() => {
    handlers.current = { onDigit, onBackspace, onSubmit, disabled }
  })

  useEffect(() => {
    if (!captureKeyboard) return
    const id = Symbol('pin-panel')
    keyboardStack.push(id)
    const onKey = (event: KeyboardEvent): void => {
      if (keyboardStack[keyboardStack.length - 1] !== id) return
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isTypingTarget(event.target)) return
      const h = handlers.current
      if (h.disabled) return
      if (/^\d$/.test(event.key)) {
        event.preventDefault()
        h.onDigit(event.key)
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        h.onBackspace()
      } else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        h.onSubmit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      const index = keyboardStack.indexOf(id)
      if (index >= 0) keyboardStack.splice(index, 1)
    }
  }, [captureKeyboard])

  const dotsLabel = pin.length === 0 ? t('screen.dotsEmpty') : t('screen.dots', { count: pin.length })
  const short = layout !== 'sheet'

  return (
    <div
      data-testid={testId}
      className={cn(
        'mx-auto flex w-full flex-col items-center gap-6',
        layout === 'screen' && 'max-w-sm',
        layout === 'inline' && 'max-w-sm',
        short && 'landscape:[@media(max-height:640px)]:max-w-3xl landscape:[@media(max-height:640px)]:flex-row landscape:[@media(max-height:640px)]:items-center landscape:[@media(max-height:640px)]:justify-center landscape:[@media(max-height:640px)]:gap-10',
        className,
      )}
    >
      <div className="flex w-full flex-col items-center gap-4 text-center">
        {layout === 'sheet' ? null : mark}
        {title || body ? (
          <div className="flex flex-col gap-2">
            {title ? <Heading className={cn('font-strong text-balance text-text', layout === 'sheet' ? 'text-title' : 'text-headline')}>{title}</Heading> : null}
            {body ? <p className="text-body text-text-muted">{body}</p> : null}
          </div>
        ) : null}
        <motion.div
          key={shakeKey}
          animate={shakeKey > 0 && !reduced ? (rich ? RICH_SHAKE : SHAKE) : undefined}
          transition={rich ? { duration: 0.24, ease: EASINGS.inOut } : { duration: 0.24, ease: 'easeOut' }}
          className="flex min-h-12 items-center justify-center"
        >
          <PinDots length={pin.length} max={Math.max(MIN_DOT_SLOTS, Math.min(pin.length, PIN_MAX_LENGTH))} label={dotsLabel} error={error} />
        </motion.div>
        <div aria-live="polite" className="flex min-h-12 w-full flex-col items-center justify-center" data-testid="pin-message">
          {message}
        </div>
        {aside}
      </div>
      <div className="flex w-full max-w-80 flex-col items-center gap-4">
        <PinKeypad
          onDigit={onDigit}
          onBackspace={onBackspace}
          biometric={biometric}
          disabled={disabled || submitting}
          backspaceLabel={t('screen.backspace')}
          label={t('screen.keypad')}
        />
        <Button variant="primary" size="lg" fullWidth loading={submitting} disabled={disabled} onClick={onSubmit} data-testid="pin-submit">
          {submitLabel}
        </Button>
        {footer}
      </div>
    </div>
  )
}
