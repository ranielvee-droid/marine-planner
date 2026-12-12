import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { CircleCheck, ICON_SIZES, ICON_STROKE, LoaderCircle, TriangleAlert } from '../icons'

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface AutosaveIndicatorProps {
  status: AutosaveStatus
  /** Shown with the error state as a 48 dp text button. */
  onRetry?: () => void
  className?: string
}

/** Autosave status (architecture §7): icon + words, polite live region. Idle renders an empty region. */
export function AutosaveIndicator({ status, onRetry, className }: AutosaveIndicatorProps) {
  const { t } = useTranslation('common')
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex min-h-5 items-center gap-1.5 text-label font-strong', className)}>
      {status === 'saving' ? (
        <>
          <LoaderCircle aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="spin-busy text-text-muted" />
          <span className="text-text-muted">{t('autosave.saving')}</span>
        </>
      ) : status === 'saved' ? (
        <>
          <CircleCheck aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="text-status-ok-fg" />
          <span className="text-text-muted">{t('autosave.saved')}</span>
        </>
      ) : status === 'error' ? (
        <>
          <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="text-status-overdue-fg" />
          <span className="text-status-overdue-fg">{t('autosave.notSaved')}</span>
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
