import { memo, type CSSProperties } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Button, Card, CardHeader, CardTitle, Figures, ProgressBar, Readout, StatusChip, Tag, TAG_ICONS } from '@/design/components'
import { cn } from '@/design/cn'
import { Plus } from '@/design/icons'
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
        <div className="mt-2 flex flex-col items-start gap-1">
          <h3 className="text-body font-strong text-text">{t('contract.emptyTitle')}</h3>
          <p className="text-body text-text-muted">{t('contract.emptyBody')}</p>
          <Button variant="tonal" leadingIcon={Plus} onClick={onOpenShip} className="mt-2">
            {t('contract.emptyAction')}
          </Button>
        </div>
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
    // Open grammar: the whole card opens the Ship tab (no footer link repeating the title).
    <Card
      as="section"
      interactive
      onClick={onOpenShip}
      aria-labelledby="home-contract-title"
      aria-describedby="home-contract-open"
      data-testid="home-contract"
      style={style}
      className={className}
    >
      <div className="flex flex-col gap-3">
        <span id="home-contract-open" className="sr-only">
          {`${ship?.name || notSet}, ${chipLabel}. ${t('contract.open')}`}
        </span>
        <CardHeader
          trailing={
            summary.status === 'ok' ? (
              <Tag icon={TAG_ICONS.current} data-testid="home-contract-on" label={chipLabel} />
            ) : (
              <StatusChip kind={summary.status} label={chipLabel} />
            )
          }
        >
          <CardTitle id="home-contract-title" as="h2">
            {t('contract.title')}
          </CardTitle>
        </CardHeader>
        <div className="-mt-2">
          <p className="text-body-lg font-strong text-text">{ship?.name || notSet}</p>
          <p className="text-body text-text-muted">{assignment.rank || notSet}</p>
        </div>

        {days === null ? (
          <p className="text-body text-text-muted">{t('contract.noSignOff')}</p>
        ) : (
          // The Readout, as on Me: the days are the figure, "d left" a small qualifier on its baseline, and
          // what they count is named under the ledger, not above it.
          <Readout data-testid="home-contract-days" value={Math.abs(days)} qualifier={days < 0 ? t('contract.daysOver') : t('contract.daysLeft')} label={t('contract.countdown')} />
        )}

        {summary.totalDays !== null && summary.contractDay !== null ? (
          <div className="flex flex-col gap-1.5">
            <ProgressBar
              label={t('contract.progress')}
              value={summary.contractDay}
              max={summary.totalDays}
              tone={summary.status === 'overdue' ? 'overdue' : summary.status === 'due' ? 'due' : 'accent'}
              valueText={t('contract.progressValue', {
                percent: Math.round((summary.contractDay / summary.totalDays) * 100),
              })}
            />
            <p data-testid="home-contract-day" className="text-label text-text-muted">
              <Trans
                t={t}
                i18nKey="contract.dayOf"
                values={{ day: summary.contractDay, total: summary.totalDays }}
                components={{
                  n: <span className="numerals text-numeral-fg" />,
                }}
              />
            </p>
          </div>
        ) : summary.contractDay === null && assignment.signOnDate ? (
          <p className="text-label text-text-muted">{t('contract.beforeSignOn')}</p>
        ) : null}

        <dl className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <dt className="text-label font-strong text-text-muted">{t('contract.signOn')}</dt>
            <dd className="mt-0.5">
              {assignment.signOnDate ? (
                <Figures text={formatYmd(assignment.signOnDate, language)} className="text-body text-text" />
              ) : (
                <span className="text-body text-text-muted">{notSet}</span>
              )}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-label font-strong text-text-muted">{t('contract.plannedSignOff')}</dt>
            <dd className="mt-0.5">
              {assignment.plannedSignOffDate ? (
                <Figures text={formatYmd(assignment.plannedSignOffDate, language)} className="text-body text-text" />
              ) : (
                <span className="text-body text-text-muted">{notSet}</span>
              )}
            </dd>
          </div>
        </dl>
      </div>
    </Card>
  )
})
