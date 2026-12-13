import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardHeader, CardTitle, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { Clock, ICON_SIZES, ICON_STROKE } from '@/design/icons'

/** Rest hours arrive in a later phase: say what will be here, not a blank stub. */
export function RestHoursCard({ className, style }: { className?: string; style?: CSSProperties }) {
  const { t } = useTranslation('home')
  return (
    <Card as="section" aria-labelledby="home-rest-title" data-testid="home-rest" style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader trailing={<StatusChip kind="neutral" size="sm" label={t('rest.laterPhase')} />}>
        <CardTitle id="home-rest-title" as="h2">
          {t('rest.title')}
        </CardTitle>
      </CardHeader>
      <div className="flex items-start gap-3">
        <Clock aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-text-faint" />
        <p className="text-body text-text-muted">{t('rest.body')}</p>
      </div>
    </Card>
  )
}
