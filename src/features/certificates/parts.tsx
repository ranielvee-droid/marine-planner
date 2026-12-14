import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Figures, StatusChip, Tag, WORKFLOW_TAG_ICONS } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { toKitWorkflow } from '@/domain/expiry'
import type { Certificate, CertificateWorkflow, Ymd } from '@/domain/types'

import { type RegisterEntry, explainStatus, maskNumber, statusChip } from './model'

/** The neutral workflow tag ("In renewal", "Submitted to agency"), or nothing for 'none'. */
export function WorkflowTag({ workflow, size = 'md' }: { workflow: CertificateWorkflow; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('certificates')
  const kit = toKitWorkflow(workflow)
  if (!kit) return null
  return <Tag size={size} icon={WORKFLOW_TAG_ICONS[kit]} label={t(`workflow.${workflow}`)} data-testid="cert-workflow-tag" />
}

/** The status placard (icon + word) of a record. */
export function CertificateStatusChip({ entry, size = 'md' }: { entry: RegisterEntry; size?: 'sm' | 'md' | 'lg' }) {
  const { t } = useTranslation()
  const chip = statusChip(entry.status, (k, o) => t(k, o ?? {}))
  return <StatusChip kind={chip.kind} label={chip.label} size={size} data-testid="cert-status" />
}

/** The sentence that explains the status ("Expires in 20 days, within your 1-month alert."). */
export function StatusExplain({ entry }: { entry: RegisterEntry }) {
  const { t, i18n } = useTranslation()
  const text = explainStatus(entry, (k, o) => t(k, o ?? {}), (ymd) => formatYmdDisplay(ymd, i18n.language))
  return (
    <p className="text-body text-text" data-testid="cert-status-explain">
      {text}
    </p>
  )
}

/** "12 Aug 2027" with its figures in the numeral face, or a word ("No expiry"). */
export function DateText({ ymd, empty }: { ymd: string | null; empty: string }) {
  const { i18n } = useTranslation()
  const shown = ymd ? formatYmdDisplay(ymd, i18n.language) : ''
  return shown ? <Figures text={shown} className="whitespace-nowrap" /> : <span>{empty}</span>
}

/** Placeholder the translated sentence carries where the figure goes; split out again below. */
const SLOT = '␟'

/**
 * A translated data line with one figure in it ("Expires {{date}}"): the words stay in the UI face and
 * only the figure takes the numeral face (DESIGN.md mono rule), whatever the word order of the language.
 */
export function FigureLine({ i18nKey, figure, values }: { i18nKey: string; figure: ReactNode; values?: Record<string, unknown> }) {
  const { t } = useTranslation('certificates')
  const parts = t(i18nKey, { ...values, date: SLOT, value: SLOT }).split(SLOT)
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part}
          {index < parts.length - 1 ? figure : null}
        </Fragment>
      ))}
    </>
  )
}

/** "Expires 13 Aug 2027" / "Expiry date 01 Dec 2026" (the placard says Expired) / "No expiry" / "No expiry date": the row's date line. */
export function ExpiryLine({ cert, today }: { cert: Pick<Certificate, 'noExpiry' | 'expiryDate'>; today: Ymd }) {
  const { t, i18n } = useTranslation('certificates')
  if (cert.noExpiry) return <>{t('list.noExpiry')}</>
  if (!cert.expiryDate) return <>{t('list.noDate')}</>
  const date = <Figures text={formatYmdDisplay(cert.expiryDate, i18n.language)} className="whitespace-nowrap" />
  return <FigureLine i18nKey={cert.expiryDate < today ? 'list.expiredOn' : 'list.expiresOn'} figure={date} />
}

/**
 * "No. •••• 000A": the number masked to its last four. The dots are hidden from screen readers, which
 * hear "Number ending 000A" instead of "bullet bullet bullet bullet".
 */
export function MaskedNumberLine({ number }: { number: string }) {
  const { t } = useTranslation('certificates')
  const masked = maskNumber(number)
  const tail = masked.split(' ')[1] ?? ''
  return (
    <>
      <span aria-hidden>
        {t('list.numberShort')} <span className="numerals whitespace-nowrap">{masked}</span>
      </span>
      <span className="visually-hidden">{tail ? t('list.numberEnding', { last: tail }) : t('list.numberHidden')}</span>
    </>
  )
}
