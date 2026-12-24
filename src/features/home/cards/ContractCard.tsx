import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Figures, HeroCard, HeroProgress, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronRight, ICON_SIZES, ICON_STROKE, Plus, Ship as ShipIcon } from '@/design/icons'
import type { Ship, ShipAssignment, Ymd } from '@/domain/types'
import { formatYmd } from '@/lib/dates'

import { contractSummary } from '../dashboard'

export interface ContractCardProps {
  assignment: ShipAssignment | null
  ship: Ship | null
  today: Ymd
  language: string
  onOpenShip: () => void
  className?: string
}

/** The blue card of Home: the current ship and rank, the days left, and today's place between the two dates. */
export const ContractCard = memo(function ContractCard({ assignment, ship, today, language, onOpenShip, className }: ContractCardProps) {
  const { t } = useTranslation('home')

  if (!assignment) {
    return (
      <HeroCard aria-labelledby="home-contract-title" data-testid="home-contract" className={cn('flex flex-col items-start gap-1.5', className)}>
        <h2 id="home-contract-title" className="text-headline font-figure-display">
          {t('contract.emptyTitle')}
        </h2>
        <p className="max-w-[36ch] text-body text-on-hero-muted">{t('contract.emptyBody')}</p>
        <Button variant="secondary" leadingIcon={Plus} onClick={onOpenShip} className="mt-4 border-transparent">
          {t('contract.emptyAction')}
        </Button>
      </HeroCard>
    )
  }

  const summary = contractSummary(assignment, today)
  const days = summary.daysRemaining
  const status =
    days === null || summary.status === 'ok' ? null : (
      <StatusChip kind={summary.status} label={days < 0 ? t('contract.statusOverdue', { count: -days }) : days === 0 ? t('contract.statusToday') : t('contract.statusDue', { count: days })} />
    )
  const dayOf = summary.totalDays !== null && summary.contractDay !== null ? t('contract.dayOfPlain', { day: summary.contractDay, total: summary.totalDays }) : null
  const dates = {
    start: assignment.signOnDate ? formatYmd(assignment.signOnDate, language) : undefined,
    end: assignment.plannedSignOffDate ? formatYmd(assignment.plannedSignOffDate, language) : undefined,
  }

  return (
    <HeroCard onOpen={onOpenShip} aria-labelledby="home-contract-title home-contract-figure" aria-describedby="home-contract-open" data-testid="home-contract" className={cn('flex flex-col', className)}>
      <span id="home-contract-open" className="sr-only">
        {t('contract.open')}
      </span>
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-tile bg-hero-chip">
          <ShipIcon size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="home-contract-title" className="text-title font-figure-display">
            {ship?.name || t('contract.notSet')}
          </h2>
          <p className="text-body text-on-hero-muted">{assignment.rank || t('contract.notSet')}</p>
        </div>
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-accent">
          <ChevronRight size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
        </span>
      </div>

      {days === null ? (
        <p id="home-contract-figure" className="mt-5 max-w-[40ch] text-body text-on-hero-muted">
          {t('contract.noSignOff')}
        </p>
      ) : (
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <p id="home-contract-figure" className="flex items-baseline gap-2" data-testid="home-contract-days">
            <span className="numerals-display text-numeral-xl">{Math.abs(days)}</span>
            <span className="text-body-lg font-strong">{days < 0 ? t('contract.heroOver', { count: -days }) : t('contract.heroLeft', { count: days })}</span>
          </p>
          {status}
        </div>
      )}

      {summary.totalDays !== null && summary.contractDay !== null && dayOf ? (
        <>
          <HeroProgress className="mt-4" label={t('contract.progress')} value={summary.contractDay} max={summary.totalDays} valueText={dayOf} start={dates.start} end={dates.end} />
          <p data-testid="home-contract-day" className="mt-3 text-label text-on-hero-muted">
            <Figures text={dayOf} />
          </p>
        </>
      ) : (
        <p className="mt-3 text-label text-on-hero-muted">{summary.contractDay === null && assignment.signOnDate ? t('contract.beforeSignOn') : null}</p>
      )}
    </HeroCard>
  )
})
