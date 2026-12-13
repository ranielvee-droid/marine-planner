import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardHeader, CardTitle, InlineNotice, Numeral, Skeleton, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'

import type { DashboardItem, ItemsState } from '../statusProvider'

export interface StatusCountCardProps {
  variant: 'overdue' | 'expiring'
  items: ItemsState
  /** Months counted as "expiring soon" (for the empty sentence). */
  windowMonths: number
  className?: string
  style?: CSSProperties
}

const MAX_ROWS = 3

/**
 * One of the two status cards. The count is the figure; the chip carries the status word and
 * glyph. Zero is a calm OK state, not an empty hole.
 */
export function StatusCountCard({ variant, items, windowMonths, className, style }: StatusCountCardProps) {
  const { t } = useTranslation('home')
  const ns = variant === 'overdue' ? 'overdue' : 'expiring'
  const titleId = `home-${variant}-title`
  const list: DashboardItem[] = items.state === 'ready' ? (variant === 'overdue' ? items.overdue : items.expiringSoon) : []
  const count = list.length
  const kind = count === 0 ? 'ok' : variant === 'overdue' ? 'overdue' : 'due'

  return (
    <Card as="section" aria-labelledby={titleId} data-testid={`home-${variant}`} style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader>
        <CardTitle id={titleId} as="h2">
          {t(`${ns}.title`)}
        </CardTitle>
      </CardHeader>
      {items.state === 'loading' ? (
        <div className="flex flex-col gap-2" aria-hidden>
          <Skeleton width="3ch" height={60} />
          <Skeleton width={128} height={32} />
        </div>
      ) : items.state === 'error' ? (
        <InlineNotice kind="error">{t('items.error')}</InlineNotice>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Numeral data-testid={`home-${variant}-count`} size="xl" value={count} />
            <StatusChip
              kind={kind}
              tone={count > 0 ? 'solid' : 'tint'}
              label={count === 0 ? t(`${ns}.emptyChip`) : t(`${ns}.count`, { count })}
            />
          </div>
          {count === 0 ? (
            <p className="text-body text-text-muted">{variant === 'overdue' ? t('overdue.emptyBody') : t('expiring.emptyBody', { months: windowMonths })}</p>
          ) : (
            <ul className="flex min-h-0 flex-col divide-y divide-divider">
              {list.slice(0, MAX_ROWS).map((item) => (
                <li key={item.id} className="flex min-h-12 items-center justify-between gap-3 py-1">
                  <span className="min-w-0 text-body text-text">{item.title}</span>
                  <StatusChip
                    size="sm"
                    kind={item.daysLeft < 0 ? 'overdue' : 'due'}
                    label={item.daysLeft < 0 ? t('overdue.daysOver', { count: -item.daysLeft }) : t('expiring.daysLeft', { count: item.daysLeft })}
                  />
                </li>
              ))}
              {count > MAX_ROWS ? <li className="py-2 text-label font-strong text-text-muted">{t(`${ns}.more`, { count: count - MAX_ROWS })}</li> : null}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}
