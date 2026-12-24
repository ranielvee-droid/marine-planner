import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, FilterPill, IconButton, InlineNotice, ListGroup, ListItem } from '@/design/components'
import { ChevronLeft, ChevronRight, FileText } from '@/design/icons'
import { DAY_MIN, normaliseWork, type TimelineInput } from '@/domain/restHours'
import type { Ymd } from '@/domain/types'

import { dayName, monthName, useHours } from './format'
import { type Month, type MonthSummary, type RestRow, monthOf } from './model'
import { RowStatus } from './parts'
import { RestBar } from './RestBar'

export interface RestMonthProps {
  month: Month
  rows: readonly RestRow[]
  summary: MonthSummary
  /** Signed on: earlier days without a record are folded away. */
  since: Ymd | null
  today: Ymd
  plan: TimelineInput['plan']
  selectedKey: string | null
  /** Phone: rows open a screen. */
  chevrons: boolean
  hero: ReactNode
  onMonth: (step: -1 | 1) => void
  onOpen: (row: RestRow) => void
  onExport: () => void
  /** Fills every open day from the watches; null when there are no watches to fill from. */
  onFill: (() => void) | null
  fillCount: number
  onSetWatches: (() => void) | null
}

/** The month, latest day first: a day is its name, its 24-hour bar, its rest and its status. */
export function RestMonth({ month, rows, summary, since, today, plan, selectedKey, chevrons, hero, onMonth, onOpen, onExport, onFill, fillCount, onSetWatches }: RestMonthProps) {
  const { t, i18n } = useTranslation('rest')
  const language = i18n.language
  const [showAhead, setShowAhead] = useState(false)
  const [showEarlier, setShowEarlier] = useState(false)
  const current = month === monthOf(today)
  const unused = (r: RestRow): boolean => r.kind === 'missing' && r.checked === null && since !== null && r.day < since
  const earlier = rows.filter(unused).length
  const shown = rows.filter((r) => (showAhead || !current || r.day <= today || r.kind === 'recorded') && (showEarlier || !unused(r)))
  const waiting = rows.findLast((r) => r.toConfirm)
  const title = monthName(month, language)

  return (
    <div className="flex flex-col gap-5" data-testid="rest-month" data-month={month}>
      {hero}
      {waiting ? (
        <InlineNotice
          kind="info"
          compact
          title={t('confirm.title', { count: summary.toConfirm })}
          data-testid="rest-to-confirm"
          action={
            <Button variant="ghost" onClick={() => onOpen(waiting)} data-testid="rest-check-planned">
              {t('confirm.action')}
            </Button>
          }
        >
        </InlineNotice>
      ) : null}
      {fillCount > 0 && (onFill || onSetWatches) ? (
        <InlineNotice
          kind="info"
          compact
          title={t('fill.title', { count: fillCount })}
          data-testid="rest-fill"
          action={
            onFill ? (
              <Button variant="ghost" onClick={onFill} data-testid="rest-fill-watches">
                {t('fill.action')}
              </Button>
            ) : (
              <Button variant="ghost" onClick={onSetWatches ?? undefined}>
                {t('fill.setWatches')}
              </Button>
            )
          }
        >
          {onFill ? null : t('fill.noWatches')}
        </InlineNotice>
      ) : null}

      <section aria-labelledby="rest-month-title" className="flex flex-col gap-3">
        <div className="flex items-center gap-1">
          <h2 id="rest-month-title" className="min-w-0 flex-1 text-title font-strong text-text" data-testid="rest-month-title">
            {title}
          </h2>
          <IconButton icon={ChevronLeft} label={t('month.previous')} onClick={() => onMonth(-1)} data-testid="rest-previous-month" />
          <IconButton icon={ChevronRight} label={t('month.next')} onClick={() => onMonth(1)} data-testid="rest-next-month" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="tonal" leadingIcon={FileText} onClick={onExport} data-testid="rest-export">
            {t('month.export')}
          </Button>
          {current ? <FilterPill label={t('month.ahead')} selected={showAhead} aria-pressed={showAhead} onClick={() => setShowAhead(!showAhead)} data-testid="rest-ahead-days" /> : null}
        </div>
        <ListGroup inset={false} label={t('month.list', { month: title })}>
          {shown.map((row) => (
            <DayRow key={row.key} row={row} today={today} plan={plan} selected={row.key === selectedKey} chevron={chevrons} onOpen={onOpen} />
          ))}
        </ListGroup>
        {earlier > 0 && !showEarlier ? (
          <Button variant="ghost" flush onClick={() => setShowEarlier(true)} data-testid="rest-earlier">
            {t('month.earlier', { count: earlier })}
          </Button>
        ) : null}
        <p className="max-w-[60ch] text-label text-text-muted">{t('month.note')}</p>
      </section>
    </div>
  )
}

function DayRow({ row, today, plan, selected, chevron, onOpen }: { row: RestRow; today: Ymd; plan: TimelineInput['plan']; selected: boolean; chevron: boolean; onOpen: (row: RestRow) => void }) {
  const { t, i18n } = useTranslation('rest')
  const hours = useHours()
  const c = row.checked
  const recorded = row.kind === 'recorded' && c !== null
  const watches = row.kind === 'ahead' && plan ? normaliseWork(plan.blocks, DAY_MIN) : null
  const rest = recorded ? t('month.rest', { hours: hours(c.rest) }) : watches ? t('month.planned') : null
  return (
    <ListItem
      data-testid="rest-row"
      data-day={row.key}
      data-kind={row.kind}
      selected={selected}
      disabled={row.kind === 'skipped'}
      chevron={chevron && row.kind !== 'skipped'}
      onSelect={() => onOpen(row)}
      title={
        <span className="flex min-h-6 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="whitespace-nowrap">
            {dayName(row.day, i18n.language)}
            {row.day === today ? <span className="font-body text-text-muted">{`, ${t('month.today').toLocaleLowerCase(i18n.language)}`}</span> : null}
          </span>
          <RowStatus row={row} />
        </span>
      }
      supporting={
        <span className="flex flex-col gap-1.5">
          {rest ? <span className="numerals">{rest}</span> : null}
          <RestBar work={recorded ? (c.source.work ?? null) : watches} length={recorded ? c.length : DAY_MIN} planned={!recorded} />
        </span>
      }
    />
  )
}
