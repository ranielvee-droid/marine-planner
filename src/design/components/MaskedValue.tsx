import { useEffect, useState, type HTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { Check, Copy, Eye, EyeOff } from '../icons'
import { useSuccessFlash } from '../motionHooks'
import { getMotionTier } from '../motionTier'
import { inSentence, lastCharacters } from '../mask'
import { IconButton } from './IconButton'
import { toast } from './toastStore'

export interface MaskedValueProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onCopy'> {
  /** The sensitive text (account number, ID number). */
  value: string | null | undefined
  /** What it is, for the buttons and the screen reader ("Account number"). */
  label: string
  /** Characters left visible at the end (default 4). */
  visibleCount?: number
  /** Re-mask after this long (default 30 s). */
  revealMs?: number
  /** Offer a Copy button (off by default: a copied number lingers on the clipboard). */
  copyable?: boolean
  /** Custom copy (e.g. a Capacitor clipboard); default uses the web clipboard. */
  onCopyValue?: (value: string) => void | Promise<void>
  /** Called whenever the value is shown or hidden. */
  onRevealChange?: (revealed: boolean) => void
}

/** Masking dot (U+2022): four of them, then the visible tail. */
const DOTS = '••••'

export const MASK_REVEAL_MS = 30_000

/**
 * Sensitive text shown as `•••• 6789` (DESIGN.md: bank and ID details masked to the last 4 until tapped).
 * A 48 dp Eye / EyeOff button reveals and hides it. It masks itself again after 30 s and whenever the app
 * goes to the background (document visibilitychange). Screen readers hear "Account number, masked, ends in 6789".
 */
export function MaskedValue({ value, label, visibleCount = 4, revealMs = MASK_REVEAL_MS, copyable = false, onCopyValue, onRevealChange, className, ...rest }: MaskedValueProps) {
  const { t } = useTranslation('kit')
  const [revealed, setRevealed] = useState(false)
  const text = value?.trim() ?? ''
  // Rich tier: Copy turns into a Check for a moment after a copy (the toast still says "copied").
  const [copies, setCopies] = useState(0)
  const copiedFlash = useSuccessFlash(copies)

  const set = (next: boolean): void => {
    setRevealed(next)
    onRevealChange?.(next)
  }

  useEffect(() => {
    if (!revealed) return
    const hide = (): void => {
      setRevealed(false)
      onRevealChange?.(false)
    }
    const timer = setTimeout(hide, revealMs)
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') hide()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', hide)
    }
  }, [revealed, revealMs, onRevealChange])

  if (!text) {
    return (
      <div className={cn('flex min-h-12 items-center text-body text-text-muted', className)} {...rest}>
        {t('masked.notSet')}
      </div>
    )
  }

  const tail = lastCharacters(text, visibleCount)
  const masked = tail ? `${DOTS} ${tail}` : DOTS
  const spoken = tail ? t('masked.endsIn', { label, last: tail }) : t('masked.maskedOnly', { label })

  const copy = async (): Promise<void> => {
    try {
      if (onCopyValue) await onCopyValue(text)
      else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
      else throw new Error('clipboard unavailable')
      setCopies((n) => n + 1)
      // The Copy -> Check swap comes with a success tick (craft rules F8); phones show no swap.
      if (getMotionTier() === 'rich') void haptics.success()
      toast({ message: t('masked.copied', { label }), kind: 'success' })
    } catch {
      toast({ message: t('masked.copyFailed'), kind: 'error' })
    }
  }

  return (
    <div className={cn('flex min-h-12 min-w-0 items-center gap-2', className)} data-revealed={revealed} {...rest}>
      <span className="min-w-0 flex-1 text-body break-all text-text">
        {revealed ? (
          <span className="numerals" data-testid="masked-text">
            {text}
          </span>
        ) : (
          <>
            <span aria-hidden className="numerals" data-testid="masked-text">
              {masked}
            </span>
            <span className="visually-hidden">{spoken}</span>
          </>
        )}
      </span>
      <IconButton icon={revealed ? EyeOff : Eye} label={revealed ? t('masked.hide', { label: inSentence(label) }) : t('masked.show', { label: inSentence(label) })} onClick={() => set(!revealed)} />
      {copyable ? <IconButton icon={copiedFlash ? Check : Copy} label={t('masked.copy', { label: inSentence(label) })} onClick={() => void copy()} /> : null}
    </div>
  )
}
