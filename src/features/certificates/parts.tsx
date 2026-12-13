import { useTranslation } from 'react-i18next'

import { StatusChip, Tag, WORKFLOW_TAG_ICONS } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { toKitWorkflow } from '@/domain/expiry'
import type { CertificateWorkflow } from '@/domain/types'

import { type RegisterEntry, explainStatus, statusChip } from './model'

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

/** Status placard, workflow tag and the sentence that explains the status. */
export function StatusBlock({ entry }: { entry: RegisterEntry }) {
  const { t, i18n } = useTranslation()
  const text = explainStatus(entry, (k, o) => t(k, o ?? {}), (ymd) => formatYmdDisplay(ymd, i18n.language))
  return (
    <div className="flex flex-col gap-2" data-testid="cert-status-block">
      <div className="flex flex-wrap items-center gap-2">
        <CertificateStatusChip entry={entry} />
        <WorkflowTag workflow={entry.cert.workflow} />
      </div>
      <p className="text-body text-text" data-testid="cert-status-explain">
        {text}
      </p>
    </div>
  )
}

/** "12 Aug 2027" in the numeral face, or a word ("No expiry"). */
export function DateText({ ymd, empty }: { ymd: string | null; empty: string }) {
  const { i18n } = useTranslation()
  const shown = ymd ? formatYmdDisplay(ymd, i18n.language) : ''
  return shown ? <span className="numerals whitespace-nowrap">{shown}</span> : <span>{empty}</span>
}
