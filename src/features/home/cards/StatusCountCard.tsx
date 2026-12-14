import { memo, type CSSProperties } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Card, CardHeader, CardTitle, InlineNotice, Readout, Skeleton, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { Calendar, ChevronRight, FileText, ICON_SIZES, ICON_STROKE, LifeBuoy, ListChecks, Plus, Ship, type LucideIcon } from '@/design/icons'

import type { DashboardItem, ItemsState } from '../statusProvider'

/** One "add" link of the empty state ("Add your first document", "Add ship equipment"). */
export interface StatusAddLink {
  href: string
  label: string
  testId: string
}

export interface StatusCountCardProps {
  variant: 'overdue' | 'expiring'
  items: ItemsState
  /** Months counted as "expiring soon" for documents (for the empty sentence). */
  windowMonths: number
  /** Rows listed before "N more": 3 on phone, 5 on tablet. */
  maxRows?: number
  /** What to add when nothing is tracked yet (only one tile carries them). */
  addLinks?: readonly StatusAddLink[]
  className?: string
  style?: CSSProperties
}

/**
 * Fixed figure slot (the height of the Readout and the 48 dp placard): the count, or the OK placard,
 * sit in the same box, so tiles side by side keep one top line.
 */
const FIGURE_SLOT = 'flex min-h-24 flex-wrap items-end gap-x-4 gap-y-2'

/** The leading glyph of a row: what kind of record it is (bare, `text-muted`, never a tinted disc). */
function itemIcon(item: DashboardItem): LucideIcon | null {
  switch (item.shipSource) {
    case 'equipment':
      return LifeBuoy
    case 'ship_certificate':
      return Ship
    case 'survey_window':
      return Calendar
    case 'checklist':
      return ListChecks
    default:
      return item.source === 'certificate' ? FileText : null
  }
}

/**
 * The item's status word, in its own register's words: documents and ship certificates "Expired 12 d
 * ago" / "Expires in 20 d"; equipment services and checklists "Overdue 3 d" / "Due in 12 d", while
 * pyrotechnics and batteries (status `expired`) say "Expired"; survey windows say when they close or open.
 */
function itemLabel(item: DashboardItem, t: TFunction<'home'>): string {
  const days = item.daysLeft
  const ago = -days
  const expiryWords = (): string => (days < 0 ? t('items.expired', { count: ago }) : days === 0 ? t('items.expiresToday') : t('items.expiresIn', { count: days }))
  const dueWords = (): string => (days < 0 ? t('items.overdue', { count: ago }) : days === 0 ? t('items.dueToday') : t('items.dueIn', { count: days }))
  if (item.source === 'certificate' || item.shipSource === 'ship_certificate') return expiryWords()
  switch (item.shipSource) {
    case 'equipment':
      return item.status === 'expired' ? expiryWords() : dueWords()
    case 'survey_window':
      if (item.status === 'missed') return days === 0 ? t('items.windowClosedToday') : t('items.windowClosed', { count: Math.max(ago, 0) })
      if (item.status === 'upcoming') return days <= 0 ? t('items.windowOpensToday') : t('items.windowOpens', { count: days })
      return days <= 0 ? t('items.windowClosesToday') : t('items.windowCloses', { count: days })
    case 'checklist':
      return item.status === 'never_done' ? t('items.notDoneYet') : dueWords()
    default:
      return dueWords()
  }
}

/**
 * One of the two status tiles. Above zero the count is the Readout's figure, its label under the
 * ledger, and the solid placard carries only the word ("Overdue", "Expiring soon"), so the number is
 * said once. Zero is one OK placard and a sentence; when nothing is tracked yet (no documents and no
 * ship records) the tile says so, never an OK it cannot vouch for, and offers what to add.
 */
export const StatusCountCard = memo(function StatusCountCard({ variant, items, windowMonths, maxRows = 3, addLinks, className, style }: StatusCountCardProps) {
  const { t } = useTranslation('home')
  const ns = variant === 'overdue' ? 'overdue' : 'expiring'
  const titleId = `home-${variant}-title`
  const list: DashboardItem[] = items.state === 'ready' ? (variant === 'overdue' ? items.overdue : items.expiringSoon) : []
  const count = list.length
  const nothingTracked = items.state === 'ready' && items.tracked === 0 && count === 0

  return (
    <Card as="section" aria-labelledby={titleId} data-testid={`home-${variant}`} style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader>
        <CardTitle id={titleId} as="h2">
          {t(`${ns}.title`)}
        </CardTitle>
      </CardHeader>
      {items.state === 'loading' ? (
        <div className={FIGURE_SLOT} aria-hidden>
          <Skeleton width={128} height={56} />
        </div>
      ) : items.state === 'error' ? (
        <InlineNotice kind="error">{t('items.error')}</InlineNotice>
      ) : nothingTracked ? (
        <>
          {/* md, not the 48 dp tile placard: nothing is tracked yet, so this is a fact, not a reading. */}
          <div className="flex min-h-8 items-center">
            <StatusChip data-testid={`home-${variant}-none`} kind="info" size="md" label={t('items.noneTitle')} />
          </div>
          <p className="text-body text-text-muted">{variant === 'overdue' ? t('overdue.noneBody') : t('expiring.noneBody')}</p>
          {addLinks && addLinks.length > 0 ? (
            <div className="-ml-3 flex flex-wrap gap-x-2">
              {addLinks.map((link) => (
                <Link
                  key={link.href}
                  to={link.href}
                  data-testid={link.testId}
                  className="inline-flex min-h-12 items-center gap-2 rounded-button px-3 font-strong text-accent-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
                >
                  <Plus aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0" />
                  {link.label}
                </Link>
              ))}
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
          <Readout
            data-testid={`home-${variant}-count`}
            value={count}
            label={t(`${ns}.countLabel`, { count })}
            status={<StatusChip kind={variant === 'overdue' ? 'overdue' : 'due'} tone="solid" size="md" label={t(`${ns}.placard`)} />}
          />
          <ul className="flex flex-col divide-y divide-divider">
            {list.slice(0, maxRows).map((item) => {
              const chip = <StatusChip size="sm" kind={variant === 'overdue' ? 'overdue' : 'due'} label={itemLabel(item, t)} />
              const Icon = itemIcon(item)
              // Each row is its own container: below 22 rem the placard drops under the name instead of
              // squeezing it to one word per line.
              const body = (
                <>
                  {Icon ? <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 self-start mt-3 text-text-muted" /> : null}
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-1 py-2 @min-[22rem]:flex-row @min-[22rem]:items-center @min-[22rem]:justify-between @min-[22rem]:gap-3">
                    <span className="min-w-0 text-body text-text">{item.title}</span>
                    {chip}
                  </span>
                </>
              )
              return (
                <li key={item.id} className="@container" data-testid={`home-${variant}-item`} data-source={item.shipSource ?? item.source}>
                  {item.href ? (
                    // The whole row opens the item (its detail); at least 48 dp tall.
                    <Link
                      to={item.href}
                      className="group/row -mx-2 flex min-h-12 items-center gap-3 rounded-button px-2 text-left transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
                    >
                      {body}
                      <ChevronRight aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint group-active/row:text-text-muted" />
                    </Link>
                  ) : (
                    <span className="flex min-h-12 items-center gap-3">{body}</span>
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
