import { memo, type CSSProperties } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Button, Card, CardHeader, CardTitle, EmptyState, Numeral, ProgressBar, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronRight, Plus, Ship as ShipIcon } from '@/design/icons'
import type { Ship, ShipAssignment, Ymd } from '@/domain/types'
import { formatYmd } from '@/lib/dates'
import { CurrentBadge } from '@/features/ship/CurrentBadge'

import { contractSummary } from '../dashboard'

export interface ContractCardProps {
  assignment: ShipAssignment | null
  ship: Ship | null
  today: Ymd
  language: string
  onOpenShip: () => void
  className?: string
  style?: CSSProperties
}

/** Current ship and rank, sign-on and planned sign-off, and the days left as the card's figure. */
export const ContractCard = memo(function ContractCard({ assignment, ship, today, language, onOpenShip, className, style }: ContractCardProps) {
  const { t } = useTranslation('home')

  if (!assignment) {
    return (
      <Card as="section" aria-labelledby="home-contract-title" data-testid="home-contract" style={style} className={cn('flex flex-col', className)}>
        <CardHeader>
          <CardTitle id="home-contract-title" as="h2">
            {t('contract.title')}
          </CardTitle>
        </CardHeader>
        <EmptyState
          className="py-4"
          icon={ShipIcon}
          title={t('contract.emptyTitle')}
          body={t('contract.emptyBody')}
          action={
            <Button variant="tonal" leadingIcon={Plus} onClick={onOpenShip}>
              {t('contract.emptyAction')}
            </Button>
          }
        />
      </Card>
    )
  }

  const summary = contractSummary(assignment, today)
  const days = summary.daysRemaining
  const chipLabel =
    days === null
      ? t('contract.statusUnknown')
      : days < 0
        ? t('contract.statusOverdue', { count: -days })
        : days === 0
          ? t('contract.statusToday')
          : summary.status === 'due'
            ? t('contract.statusDue', { count: days })
            : t('contract.statusOk')
  const notSet = t('contract.notSet')

  return (
    <Card as="section" aria-labelledby="home-contract-title" data-testid="home-contract" style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader trailing={summary.status === 'ok' ? <CurrentBadge size="md" data-testid="home-contract-on" label={chipLabel} /> : <StatusChip kind={summary.status} label={chipLabel} />}>
        <CardTitle id="home-contract-title" as="h2">
          {t('contract.title')}
        </CardTitle>
        <p className="mt-1 text-body-lg font-strong text-text">{ship?.name || notSet}</p>
        <p className="text-body text-text-muted">{assignment.rank || notSet}</p>
      </CardHeader>

      {days === null ? (
        <p className="text-body text-text-muted">{t('contract.noSignOff')}</p>
      ) : (
        <Numeral
          data-testid="home-contract-days"
          size="xl"
          value={Math.abs(days)}
          qualifier={days < 0 ? t('contract.daysOver') : t('contract.daysLeft')}
        />
      )}

      {summary.totalDays !== null && summary.contractDay !== null ? (
        <div className="flex flex-col gap-1.5">
          <ProgressBar
            label={t('contract.progress')}
            value={summary.contractDay}
            max={summary.totalDays}
            tone={summary.status === 'overdue' ? 'overdue' : summary.status === 'due' ? 'due' : 'accent'}
            valueText={t('contract.progressValue', { percent: Math.round((summary.contractDay / summary.totalDays) * 100) })}
          />
          <p data-testid="home-contract-day" className="text-label text-text-muted">
            <Trans
              t={t}
              i18nKey="contract.dayOf"
              values={{ day: summary.contractDay, total: summary.totalDays }}
              components={{ n: <span className="numerals text-numeral-fg" /> }}
            />
          </p>
        </div>
      ) : summary.contractDay === null && assignment.signOnDate ? (
        <p className="text-label text-text-muted">{t('contract.beforeSignOn')}</p>
      ) : null}

      <dl className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <dt className="text-label font-strong text-text-muted">{t('contract.signOn')}</dt>
          <dd className="mt-0.5">{assignment.signOnDate ? <Numeral value={formatYmd(assignment.signOnDate, language)} /> : <span className="text-body text-text-muted">{notSet}</span>}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-label font-strong text-text-muted">{t('contract.plannedSignOff')}</dt>
          <dd className="mt-0.5">
            {assignment.plannedSignOffDate ? (
              <Numeral value={formatYmd(assignment.plannedSignOffDate, language)} />
            ) : (
              <span className="text-body text-text-muted">{notSet}</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex justify-end">
        <Button variant="ghost" trailingIcon={ChevronRight} onClick={onOpenShip}>
          {t('contract.open')}
        </Button>
      </div>
    </Card>
  )
})
