import { memo, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardHeader, CardTitle, InlineNotice, Numeral, Skeleton, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'

import type { DashboardItem, ItemsState } from '../statusProvider'

export interface StatusCountCardProps {
  variant: 'overdue' | 'expiring'
  items: ItemsState
  /** Months counted as "expiring soon" (for the empty sentence). */
  windowMonths: number
  /**
   * Tablet grid: the dashboard tile. The 48 dp placard carries the status (solid when there are
   * items) and the reading is centred in the space under the title, whatever the row height.
   */
  tile?: boolean
  className?: string
  style?: CSSProperties
}

const MAX_ROWS = 3

/**
 * Fixed figure slot (the height of a numeral-xl line): the count, or the OK placard when there is
 * nothing, sits in the same box, so the two tiles side by side keep one top line.
 */
const FIGURE_SLOT = 'flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2'

/**
 * One of the two status cards. Above zero the count is the figure and the solid chip carries the
 * status word and glyph. Zero is one calm OK placard and one line, not a big "0".
 */
export const StatusCountCard = memo(function StatusCountCard({ variant, items, windowMonths, tile = false, className, style }: StatusCountCardProps) {
  const { t } = useTranslation('home')
  const ns = variant === 'overdue' ? 'overdue' : 'expiring'
  const titleId = `home-${variant}-title`
  const list: DashboardItem[] = items.state === 'ready' ? (variant === 'overdue' ? items.overdue : items.expiringSoon) : []
  const count = list.length

  return (
    <Card as="section" aria-labelledby={titleId} data-testid={`home-${variant}`} style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader>
        <CardTitle id={titleId} as="h2">
          {t(`${ns}.title`)}
        </CardTitle>
      </CardHeader>
      <div className={cn('flex flex-col gap-3', tile && 'my-auto')}>
        {items.state === 'loading' ? (
          <div className={FIGURE_SLOT} aria-hidden>
            <Skeleton width={128} height={48} />
          </div>
        ) : items.state === 'error' ? (
          <InlineNotice kind="error">{t('items.error')}</InlineNotice>
        ) : count === 0 ? (
          <>
            <div className={FIGURE_SLOT}>
              <StatusChip data-testid={`home-${variant}-ok`} kind="ok" size="lg" label={t(`${ns}.emptyChip`)} />
            </div>
            <p className="text-body text-text-muted">{variant === 'overdue' ? t('overdue.emptyBody') : t('expiring.emptyBody', { months: windowMonths })}</p>
          </>
        ) : (
          <>
            <div className={FIGURE_SLOT}>
              <Numeral data-testid={`home-${variant}-count`} size="xl" value={count} />
              <StatusChip kind={variant === 'overdue' ? 'overdue' : 'due'} tone="solid" size={tile ? 'lg' : 'md'} label={t(`${ns}.count`, { count })} />
            </div>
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
          </>
        )}
      </div>
    </Card>
  )
})
