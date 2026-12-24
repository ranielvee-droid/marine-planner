import { memo } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Card, CardHeader, CardTitle, IconTile, InlineNotice, Skeleton, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronRight, ClipboardList, FileText, ICON_SIZES, ICON_STROKE, Plus } from '@/design/icons'

import type { DashboardItem, ItemsState } from '../statusProvider'

/** The add link of the empty state ("Add your first document"). */
export interface AttentionAddLink {
  href: string
  label: string
  testId: string
}

export interface AttentionCardProps {
  items: ItemsState
  /** Months counted as "expiring soon" for documents (for the empty sentence). */
  windowMonths: number
  /** Rows listed before "N more". */
  maxRows: number
  addLinks?: readonly AttentionAddLink[]
  className?: string
}

/** Id of the card's title: the stat tiles move focus here. */
export const ATTENTION_TITLE_ID = 'home-attention-title'

/** The item's status word: documents "Expired 12 d ago" / "Expires in 20 d"; anything else "Overdue 3 d" / "Due in 12 d". */
function itemLabel(item: DashboardItem, t: TFunction<'home'>): string {
  if (item.statusLabel) return item.statusLabel
  const days = item.daysLeft
  const ago = -days
  const expiryWords = (): string => (days < 0 ? t('items.expired', { count: ago }) : days === 0 ? t('items.expiresToday') : t('items.expiresIn', { count: days }))
  const dueWords = (): string => (days < 0 ? t('items.overdue', { count: ago }) : days === 0 ? t('items.dueToday') : t('items.dueIn', { count: days }))
  return item.source === 'certificate' ? expiryWords() : dueWords()
}

/**
 * What needs action, most urgent first: everything overdue, then what falls due soon. Each row opens its
 * document or job. With nothing tracked yet the card says so, never an OK it cannot vouch for, and offers
 * what to add.
 */
export const AttentionCard = memo(function AttentionCard({ items, windowMonths, maxRows, addLinks, className }: AttentionCardProps) {
  const { t } = useTranslation('home')
  const rows =
    items.state === 'ready'
      ? [...items.overdue.map((item) => ({ item, kind: 'overdue' as const })), ...items.expiringSoon.map((item) => ({ item, kind: 'due' as const }))]
      : []
  const nothingTracked = items.state === 'ready' && items.tracked === 0 && rows.length === 0
  const hidden = rows.length - maxRows
  return (
    <Card as="section" aria-labelledby={ATTENTION_TITLE_ID} data-testid="home-attention" className={cn('flex flex-col gap-2', className)}>
      <CardHeader trailing={items.state === 'ready' && rows.length === 0 && !nothingTracked ? <StatusChip data-testid="home-attention-ok" kind="ok" label={t('attention.ok')} /> : undefined}>
        <CardTitle id={ATTENTION_TITLE_ID} as="h2" tabIndex={-1} className="outline-none">
          {t('attention.title')}
        </CardTitle>
      </CardHeader>
      {items.state === 'loading' ? (
        <div className="flex flex-col gap-3 py-2" aria-hidden>
          <Skeleton height={40} />
          <Skeleton height={40} />
        </div>
      ) : items.state === 'error' ? (
        <InlineNotice kind="error">{t('items.error')}</InlineNotice>
      ) : nothingTracked ? (
        <>
          <p className="text-body text-text-muted" data-testid="home-attention-none">
            {t('attention.noneBody')}
          </p>
          {addLinks?.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              data-testid={link.testId}
              className="mt-1 inline-flex min-h-12 items-center gap-2 self-start rounded-button bg-accent-muted px-5 font-strong text-accent-text transition-colors duration-(--duration-1) ease-out hover:bg-accent-muted-pressed active:bg-accent-muted-pressed"
            >
              <Plus aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0" />
              {link.label}
            </Link>
          ))}
        </>
      ) : rows.length === 0 ? (
        <p className="text-body text-text-muted">{t('attention.emptyBody', { months: windowMonths })}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-divider">
          {rows.slice(0, maxRows).map(({ item, kind }) => {
            const body = (
              <>
                <IconTile icon={item.source === 'certificate' ? FileText : ClipboardList} />
                {/* Each row is its own container: when narrow, the placard drops under the name. */}
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1 py-2.5 @min-[24rem]:flex-row @min-[24rem]:items-center @min-[24rem]:justify-between @min-[24rem]:gap-3">
                  <span className="min-w-0 text-body font-strong text-text">{item.title}</span>
                  <StatusChip size="sm" kind={kind} label={itemLabel(item, t)} />
                </span>
              </>
            )
            return (
              <li key={item.id} className="@container" data-testid={kind === 'overdue' ? 'home-overdue-item' : 'home-expiring-item'} data-source={item.source}>
                {item.href ? (
                  <Link
                    to={item.href}
                    className="group/row -mx-2 flex min-h-14 items-center gap-3 rounded-key px-2 text-left transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
                  >
                    {body}
                    <ChevronRight aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint group-active/row:text-text-muted" />
                  </Link>
                ) : (
                  <span className="flex min-h-14 items-center gap-3">{body}</span>
                )}
              </li>
            )
          })}
          {hidden > 0 ? <li className="py-3 text-label font-strong text-text-muted">{t('attention.more', { count: hidden })}</li> : null}
        </ul>
      )}
    </Card>
  )
})
