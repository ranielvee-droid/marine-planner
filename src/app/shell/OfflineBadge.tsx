import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { CloudOff, ICON_SIZES, ICON_STROKE } from '@/design/icons'

/** Quiet reassurance that nothing needs a signal. Not a status placard: neutral, hairline frame. */
export function OfflineBadge({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <span
      data-testid="offline-badge"
      className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-pill border border-border px-3 text-label font-strong text-text-muted', className)}
    >
      <CloudOff aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span>{t('shell:offline')}</span>
    </span>
  )
}
