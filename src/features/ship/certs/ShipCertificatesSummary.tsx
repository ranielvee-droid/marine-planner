import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Card, CardHeader, CardTitle, InlineNotice, Skeleton, StatusChip } from '@/design/components'
import { Calendar, ICON_STROKE } from '@/design/icons'
import { useShipClock, useShipContext } from '@/features/ship/checks/useShipContext'

import { WindowText } from './CertList'
import { summaryCounts, windowLine } from './model'
import { SHIP_CERTS_BASE } from './paths'
import { useShipCertificates } from './useShipCertificates'

export interface ShipCertificatesSummaryProps {
  /** Whose certificates (default: the current contract's ship). */
  shipId?: string | null
  className?: string
}

/** How many open survey windows the card names before it stops. */
const WINDOW_LINES = 3

/**
 * Ship hub summary: expired and expiring certificates as placards, then each survey window open now
 * ("Safety Equipment: annual survey window open until 14 Mar 2027"). The whole card opens /ship/certificates.
 */
export function ShipCertificatesSummary({ shipId: given, className }: ShipCertificatesSummaryProps) {
  const { t } = useTranslation('ship-checks')
  const navigate = useNavigate()
  const { language } = useShipClock()
  const { load: ctx } = useShipContext()
  const shipId = given !== undefined ? given : ctx.state === 'ready' ? (ctx.ship?.id ?? null) : null
  const { load } = useShipCertificates(shipId)

  let body
  if ((given === undefined && ctx.state === 'loading') || (shipId && load.state === 'loading')) {
    body = (
      <div className="flex flex-wrap gap-2" aria-hidden>
        <Skeleton width={120} height={32} />
        <Skeleton width={140} height={32} />
      </div>
    )
  } else if (ctx.state === 'error' || load.state === 'error') {
    body = <InlineNotice kind="error">{t('certs.loadError')}</InlineNotice>
  } else if (!shipId) {
    body = <p className="text-body text-text-muted">{t('summary.noShip')}</p>
  } else if (load.state === 'ready' && load.entries.length === 0) {
    body = <p className="text-body text-text-muted">{t('certs.summary.empty')}</p>
  } else if (load.state === 'ready') {
    const counts = summaryCounts(load.entries)
    const open = load.entries.flatMap((e) => e.windows.filter((w) => w.status === 'open').map((w) => ({ entry: e, window: w })))
    const valid = counts.total - counts.expired - counts.expiring
    body = (
      <>
        <div className="flex flex-wrap gap-2" data-testid="ship-certs-summary-counts">
          {counts.expired > 0 ? <StatusChip kind="overdue" tone="solid" label={t('certs.summary.expired', { count: counts.expired })} /> : null}
          {counts.expiring > 0 ? <StatusChip kind="due" label={t('certs.summary.expiring', { count: counts.expiring })} /> : null}
          {valid > 0 ? <StatusChip kind="ok" label={t('certs.summary.valid', { count: valid })} /> : null}
        </div>
        {open.length === 0 ? (
          <p className="text-body text-text-muted">{t('certs.summary.noWindows')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="ship-certs-summary-windows">
            {open.slice(0, WINDOW_LINES).map(({ entry, window }) => (
              <li key={`${entry.cert.id}-${window.index}`} className="flex items-start gap-2 text-body text-text">
                <Calendar aria-hidden size={20} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-text-muted" />
                <span>
                  {entry.label}: <WindowText line={windowLine(window)} language={language} />
                </span>
              </li>
            ))}
            {open.length > WINDOW_LINES ? <li className="text-label text-text-muted">{t('certs.summary.moreWindows', { count: open.length - WINDOW_LINES })}</li> : null}
          </ul>
        )}
      </>
    )
  }

  return (
    <Card
      interactive
      onClick={() => void navigate(SHIP_CERTS_BASE)}
      aria-labelledby="ship-certs-summary-title"
      aria-describedby="ship-certs-summary-body"
      data-testid="ship-certs-summary"
      className={className}
    >
      <CardHeader>
        <CardTitle id="ship-certs-summary-title" as="h2">
          {t('certs.summary.title')}
        </CardTitle>
      </CardHeader>
      <div id="ship-certs-summary-body" className="mt-3 flex flex-col gap-3">
        {body}
      </div>
    </Card>
  )
}
