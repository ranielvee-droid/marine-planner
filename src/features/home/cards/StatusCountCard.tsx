import { memo, type CSSProperties } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Card, CardHeader, CardTitle, InlineNotice, Numeral, Skeleton, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronRight, ICON_SIZES, ICON_STROKE, Plus } from '@/design/icons'

import type { DashboardItem, ItemsState } from '../statusProvider'

export interface StatusCountCardProps {
  variant: 'overdue' | 'expiring'
  items: ItemsState
  /** Months counted as "expiring soon" (for the empty sentence). */
  windowMonths: number
  /** Rows listed before "N more": 3 on phone, 5 on tablet. */
  maxRows?: number
  /** Where "Add your first document" goes when the register is empty (only one tile carries it). */
  addHref?: string
  className?: string
  style?: CSSProperties
}

/**
 * Fixed figure slot (the height of a numeral-xl line and the 48 dp placard): the count and its
 * placard, or the OK / "No documents yet" placard, sit in the same box, so tiles side by side keep one
 * top line.
 */
const FIGURE_SLOT = 'flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2'

/** The item's status word, in the register's own words for documents ("Expired · 12 d", "In 20 d"). */
function itemLabel(item: DashboardItem, t: TFunction<'home'>): string {
  const document = item.source === 'certificate'
  if (item.daysLeft < 0) return document ? t('items.expired', { count: -item.daysLeft }) : t('items.overdue', { count: -item.daysLeft })
  if (item.daysLeft === 0) return document ? t('items.expiresToday') : t('items.dueToday')
  return document ? t('items.expiresIn', { count: item.daysLeft }) : t('items.dueIn', { count: item.daysLeft })
}

/**
 * One of the two status tiles. Above zero the count is the figure and the solid placard carries only
 * the word ("Overdue", "Expiring soon"), so the number is said once. Zero is one calm OK placard and a
 * line; an empty register is a neutral "No documents yet", never an OK it cannot vouch for.
 */
export const StatusCountCard = memo(function StatusCountCard({ variant, items, windowMonths, maxRows = 3, addHref, className, style }: StatusCountCardProps) {
  const { t } = useTranslation('home')
  const ns = variant === 'overdue' ? 'overdue' : 'expiring'
  const titleId = `home-${variant}-title`
  const list: DashboardItem[] = items.state === 'ready' ? (variant === 'overdue' ? items.overdue : items.expiringSoon) : []
  const count = list.length
  const registerEmpty = items.state === 'ready' && items.tracked === 0 && count === 0

  return (
    <Card as="section" aria-labelledby={titleId} data-testid={`home-${variant}`} style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader>
        <CardTitle id={titleId} as="h2">
          {t(`${ns}.title`)}
        </CardTitle>
      </CardHeader>
      {items.state === 'loading' ? (
        <div className={FIGURE_SLOT} aria-hidden>
          <Skeleton width={128} height={48} />
        </div>
      ) : items.state === 'error' ? (
        <InlineNotice kind="error">{t('items.error')}</InlineNotice>
      ) : registerEmpty ? (
        <>
          {/* md, not the 48 dp tile placard: nothing is tracked yet, so this is a quiet fact, not a reading. */}
          <div className="flex min-h-8 items-center">
            <StatusChip data-testid={`home-${variant}-none`} kind="info" size="md" label={t('items.noneTitle')} />
          </div>
          <p className="text-body text-text-muted">{variant === 'overdue' ? t('overdue.noneBody') : t('expiring.noneBody', { months: windowMonths })}</p>
          {addHref ? (
            <div>
              <Link
                to={addHref}
                data-testid="home-add-document"
                className="-ml-3 inline-flex min-h-12 items-center gap-2 rounded-button px-3 font-strong text-accent-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
              >
                <Plus aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0" />
                {t('items.addFirst')}
              </Link>
            </div>
          ) : null}
        </>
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
            <StatusChip kind={variant === 'overdue' ? 'overdue' : 'due'} tone="solid" size="lg" label={t(`${ns}.placard`)} />
          </div>
          <ul className="flex flex-col divide-y divide-divider">
            {list.slice(0, maxRows).map((item) => {
              const chip = <StatusChip size="sm" kind={item.daysLeft < 0 ? 'overdue' : 'due'} label={itemLabel(item, t)} />
              // Each row is its own container: below 22 rem the placard drops under the name instead of
              // squeezing it to one word per line.
              const body = (
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1 py-2 @min-[22rem]:flex-row @min-[22rem]:items-center @min-[22rem]:justify-between @min-[22rem]:gap-3">
                  <span className="min-w-0 text-body text-text">{item.title}</span>
                  {chip}
                </span>
              )
              return (
                <li key={item.id} className="@container" data-testid={`home-${variant}-item`}>
                  {item.href ? (
                    // The whole row opens the item (a document's detail); at least 48 dp tall.
                    <Link
                      to={item.href}
                      className="-mx-2 flex min-h-12 items-center gap-2 rounded-button px-2 text-left transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
                    >
                      {body}
                      <ChevronRight aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint" />
                    </Link>
                  ) : (
                    <span className="flex min-h-12 items-center">{body}</span>
                  )}
                </li>
              )
            })}
            {count > maxRows ? <li className="py-3 text-label font-strong text-text-muted">{t(`${ns}.more`, { count: count - maxRows })}</li> : null}
          </ul>
        </>
      )}
    </Card>
  )
})
