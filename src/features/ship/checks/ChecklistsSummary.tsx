import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Card, CardHeader, CardTitle, InlineNotice, Skeleton, StatusChip } from '@/design/components'

import { dueChip } from './model'
import { CHECKLISTS_BASE } from './paths'
import { useChecklists } from './useChecklists'
import { useShipContext } from './useShipContext'

export interface ChecklistsSummaryProps {
  /** Whose checklists (default: the current contract's ship). */
  shipId?: string | null
  className?: string
}

/**
 * Ship hub summary: each checklist with its next due as the placard, the due one first. The whole card
 * opens /ship/checklists (open grammar).
 */
export function ChecklistsSummary({ shipId: given, className }: ChecklistsSummaryProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const navigate = useNavigate()
  const { load: ctx } = useShipContext()
  const shipId = given !== undefined ? given : ctx.state === 'ready' ? (ctx.ship?.id ?? null) : null
  const { load } = useChecklists(shipId)

  let body
  if ((given === undefined && ctx.state === 'loading') || (shipId && load.state === 'loading')) {
    body = (
      <div className="flex flex-col gap-2" aria-hidden>
        <Skeleton height={24} />
        <Skeleton height={24} />
      </div>
    )
  } else if (ctx.state === 'error' || load.state === 'error') {
    body = <InlineNotice kind="error">{t('screen.loadError')}</InlineNotice>
  } else if (!shipId) {
    body = <p className="text-body text-text-muted">{t('summary.noShip')}</p>
  } else if (load.state === 'ready' && load.entries.length === 0) {
    body = <p className="text-body text-text-muted">{t('summary.empty')}</p>
  } else if (load.state === 'ready') {
    body = (
      <ul className="m-0 flex list-none flex-col p-0" data-testid="checklists-summary-rows">
        {load.entries.map((entry) => {
          const chip = dueChip(entry.due, (k, o) => tAll(k, o ?? {}))
          return (
            <li key={entry.template.id} className="flex items-center justify-between gap-3 border-b border-divider py-2 last:border-b-0">
              <span className="min-w-0 text-body text-text">{entry.template.title}</span>
              <StatusChip kind={chip.kind} label={chip.label} size="sm" />
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <Card
      interactive
      onClick={() => void navigate(CHECKLISTS_BASE)}
      aria-labelledby="checklists-summary-title"
      aria-describedby="checklists-summary-body"
      data-testid="checklists-summary"
      className={className}
    >
      <CardHeader>
        <CardTitle id="checklists-summary-title" as="h2">
          {t('summary.title')}
        </CardTitle>
      </CardHeader>
      <div id="checklists-summary-body" className="mt-3 flex flex-col gap-3">
        {body}
      </div>
    </Card>
  )
}
