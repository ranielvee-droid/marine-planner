import { memo, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardHeader, CardTitle } from '@/design/components'
import { cn } from '@/design/cn'
import { CalendarDays, ICON_SIZES, ICON_STROKE } from '@/design/icons'

/**
 * Later-phase features folded into one row at the bottom of Home, so the cards with data come first.
 * Each entry says what will be here, not a blank stub. Flat (soft-surface.md §5b): a note about the
 * future is content, not something to act on, so it sits on the panel with a hairline frame.
 */
export const ComingSoonCard = memo(function ComingSoonCard({ className, style }: { className?: string; style?: CSSProperties }) {
  const { t } = useTranslation('home')
  return (
    <Card as="section" variant="flat" aria-labelledby="home-later-title" data-testid="home-later" style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader>
        <CardTitle id="home-later-title" as="h2">
          {t('later.title')}
        </CardTitle>
      </CardHeader>
      <ul className="flex flex-col">
        <li className="flex items-start gap-3" data-testid="home-later-rest">
          <CalendarDays aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-text-muted" />
          <div className="min-w-0">
            <p className="text-body font-strong text-text">{t('later.restTitle')}</p>
            <p className="text-body text-text-muted">{t('later.restBody')}</p>
          </div>
        </li>
      </ul>
    </Card>
  )
})
