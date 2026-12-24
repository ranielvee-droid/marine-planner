import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Card, CardHeader, CardTitle, InlineNotice, Skeleton, StatusChip } from '@/design/components'
import { FileText, ICON_SIZES, ICON_STROKE, ListChecks } from '@/design/icons'
import { formatYmdDisplay } from '@/design/dates'
import { certificateTypeLabel } from '@/domain/certificatePresets'
import { certificateStatus } from '@/domain/expiry'

import { healthTotals } from './model'
import { checkDate, defaultBasis, nextContractIssues, useNextContractData } from './nextContract'
import { useStatusContext } from './useRegisterData'

export interface CertificatesSummaryCardProps {
  /** Whose documents (default: the app's person). */
  personId?: string
  className?: string
}

/**
 * Me screen summary of Documents: expired / expiring soon / valid as status placards, and the
 * next-contract check's result in one line. The whole card opens /me/certificates.
 */
export function CertificatesSummaryCard({ personId, className }: CertificatesSummaryCardProps) {
  const { t, i18n } = useTranslation('certificates')
  const { today, alerts } = useStatusContext()
  const { load } = useNextContractData(today, personId)
  const navigate = useNavigate()

  let body
  if (load.state === 'loading') {
    body = (
      <div className="flex flex-wrap gap-2" aria-hidden>
        <Skeleton width={112} height={32} />
        <Skeleton width={140} height={32} />
        <Skeleton width={96} height={32} />
      </div>
    )
  } else if (load.state === 'error') {
    body = <InlineNotice kind="error">{t('summary.loadError')}</InlineNotice>
  } else if (load.data.certificates.length === 0) {
    body = <p className="text-body text-text-muted">{t('summary.empty')}</p>
  } else {
    const { certificates, dates } = load.data
    const entries = certificates.map((cert) => ({ cert, status: certificateStatus(cert, today, alerts), label: certificateTypeLabel(cert, (k) => t(k)) }))
    const totals = healthTotals(entries)
    const until = checkDate(defaultBasis(dates), dates)
    const issues = nextContractIssues(certificates, until, today)
    const date = until ? formatYmdDisplay(until, i18n.language) : ''
    const fine = totals.valid
    body = (
      <>
        <div className="flex flex-wrap gap-2" data-testid="cert-summary-counts">
          {totals.expired > 0 ? <StatusChip kind="overdue" tone="solid" label={t('summary.expired', { count: totals.expired })} /> : null}
          {totals.expiring > 0 ? <StatusChip kind="due" label={t('summary.expiring', { count: totals.expiring })} /> : null}
          <StatusChip kind="ok" label={t('summary.valid', { count: fine })} />
        </div>
        <p className="flex items-start gap-2 text-body text-text" data-testid="cert-summary-next">
          <ListChecks aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-text-muted" />
          <span>
            {!until
              ? t('summary.nextNoDate')
              : issues.length === 0
                ? t('summary.nextOk', { date })
                : t('summary.nextFail', { count: issues.length, date })}
          </span>
        </p>
      </>
    )
  }

  // The Me hub's open grammar: the whole card is one target (Card interactive) with the chevron in its header.
  return (
    <Card
      interactive
      onClick={() => void navigate('/me/certificates')}
      aria-labelledby="cert-summary-title"
      aria-describedby="cert-summary-body"
      data-testid="cert-summary"
      className={className}
    >
      <CardHeader icon={FileText} iconTone="indigo">
        <CardTitle id="cert-summary-title" as="h2">
          {t('summary.title')}
        </CardTitle>
      </CardHeader>
      <div id="cert-summary-body" className="mt-3 flex flex-col gap-3">
        {body}
      </div>
    </Card>
  )
}
