import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { InlineNotice, Skeleton, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronRight, FileText, ICON_SIZES, ICON_STROKE, ListChecks } from '@/design/icons'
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
 * Me screen summary of the register: expired / expiring soon / valid as status placards, and the
 * "Documents for next contract" result in one line. The whole card opens /me/certificates.
 */
export function CertificatesSummaryCard({ personId, className }: CertificatesSummaryCardProps) {
  const { t, i18n } = useTranslation('certificates')
  const { today, alerts } = useStatusContext()
  const { load } = useNextContractData(today, personId)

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

  return (
    <Link
      to="/me/certificates"
      data-testid="cert-summary"
      className={cn(
        'flex flex-col gap-3 rounded-card border border-border bg-surface p-4 text-text shadow-(--shadow-1) transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed medium:p-5',
        className,
      )}
    >
      <span className="flex items-center gap-3">
        <FileText aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
        <span className="min-w-0 flex-1 text-title font-strong">{t('summary.title')}</span>
        <ChevronRight aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint" />
      </span>
      {body}
    </Link>
  )
}
