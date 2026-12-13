import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, LoaderCircle, TriangleAlert } from '../icons'
import { useRichMotion } from '../motionTier'
import { SuccessCheck } from './MotionGlyph'

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface AutosaveIndicatorProps {
  status: AutosaveStatus
  /** Shown with the error state as a 48 dp text button. */
  onRetry?: () => void
  /**
   * Hidden until the first change: nothing shows (the live region stays, empty) until this indicator
   * has seen `saving` or `error`, so a form that just opened never claims "Saved". Use it on edit
   * screens whose save hook starts in `saved`. Callers that already know may pass `idle` instead.
   */
  showOnlyAfterChange?: boolean
  className?: string
}

/** Autosave status (architecture §7): icon + words, polite live region. Idle renders an empty region. */
export function AutosaveIndicator({ status, onRetry, showOnlyAfterChange = false, className }: AutosaveIndicatorProps) {
  const { t } = useTranslation('common')
  const [changed, setChanged] = useState(status === 'saving' || status === 'error')
  // Derived state: latch the first change during render (no effect, no extra frame showing "Saved").
  if (!changed && (status === 'saving' || status === 'error')) setChanged(true)
  const shown: AutosaveStatus = showOnlyAfterChange && !changed ? 'idle' : status
  // Rich tier (tablets): once the field has changed, each new state's words rise in and "Saved" draws
  // its check. The words and the live region are the same on every device.
  const swap = useRichMotion() && changed
  const words = swap ? 'motion-text-in' : undefined
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex min-h-5 items-center gap-1.5 text-label font-strong', className)}>
      {shown === 'saving' ? (
        <>
          <LoaderCircle aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="spin-busy text-text-muted" />
          <span className={cn('text-text-muted', words)}>{t('autosave.saving')}</span>
        </>
      ) : shown === 'saved' ? (
        <>
          <SuccessCheck size={ICON_SIZES.sm} animate={swap} />
          <span className={cn('text-text-muted', words)}>{t('autosave.saved')}</span>
        </>
      ) : shown === 'error' ? (
        <>
          <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="text-status-overdue-fg" />
          <span className={cn('text-status-overdue-fg', words)}>{t('autosave.notSaved')}</span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="-my-3.5 ml-1 min-h-12 cursor-pointer rounded-button px-2 text-label font-strong text-accent-text underline underline-offset-4 hover:bg-state-hover"
            >
              {t('autosave.retry')}
            </button>
          ) : null}
        </>
      ) : null}
    </span>
  )
}
