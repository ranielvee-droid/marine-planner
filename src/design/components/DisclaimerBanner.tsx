import type { HTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, Info } from '../icons'

/** The fixed cross-check sentence every navigation tool carries (common: disclaimer.crossCheck). Compact. */
export function DisclaimerBanner({ className, ...rest }: Omit<HTMLAttributes<HTMLParagraphElement>, 'children'>) {
  const { t } = useTranslation('common')
  return (
    <p className={cn('flex items-start gap-2 rounded-chip border border-border bg-bg-sunken px-3 py-2 text-label text-text-muted', className)} {...rest}>
      <Info aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span>{t('disclaimer.crossCheck')}</span>
    </p>
  )
}
