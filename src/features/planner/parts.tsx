import { useTranslation } from 'react-i18next'

import { StatusChip, Tag } from '@/design/components'
import { CircleDashed, Flag, RotateCw } from '@/design/icons'
import { dueInSpan, jobOrderHealth, overdueSpan } from '@/domain/jobOrders'
import type { JobOrder, JobOrderStatus } from '@/domain/types'

import { useSpanText } from './format'

/**
 * The job's health as the status placard (icon + word): Overdue 3 h, Due in 2 h (within 24 h), Done.
 * Nothing for a job that is neither urgent nor done: the time says enough (one signal per row).
 */
export function JobHealthChip({ job, nowMs, size = 'sm', className }: { job: JobOrder; nowMs: number; size?: 'sm' | 'md'; className?: string }) {
  const { t } = useTranslation('planner')
  const spanText = useSpanText()
  const health = jobOrderHealth(job, nowMs)
  if (health === 'done') return <StatusChip kind="ok" size={size} label={t('health.done')} className={className} data-health="done" />
  if (health === 'overdue') {
    const span = overdueSpan(job, nowMs)
    return <StatusChip kind="overdue" size={size} label={span ? t('health.overdue', { span: spanText(span) }) : t('health.overdueNow')} className={className} data-health="overdue" />
  }
  if (health === 'due_soon') {
    const span = dueInSpan(job, nowMs)
    return <StatusChip kind="due" size={size} label={span ? t('health.dueIn', { span: spanText(span) }) : t('health.dueNow')} className={className} data-health="due_soon" />
  }
  return null
}

const STATUS_ICONS = { to_do: CircleDashed, in_progress: RotateCw } as const

/** The work state as a neutral Tag (a fact, not health): "In progress"; "To do" only where asked. */
export function JobStatusTag({ status, showToDo = false, size = 'sm' }: { status: JobOrderStatus; showToDo?: boolean; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('planner')
  if (status === 'done' || (status === 'to_do' && !showToDo)) return null
  return <Tag size={size} icon={STATUS_ICONS[status]} label={t(`status.${status}`)} data-job-status={status} />
}

export function PriorityTag({ job, size = 'sm' }: { job: JobOrder; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('planner')
  return job.priority === 'high' && job.status !== 'done' ? <Tag size={size} icon={Flag} label={t('priority.high')} data-priority="high" /> : null
}
