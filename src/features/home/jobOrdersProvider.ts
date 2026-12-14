/**
 * Home source for job orders (`DashboardItemsProvider`): the Planner's overdue job orders join the
 * documents in the Overdue tile, with their own icon (ClipboardList) and their status in hours or days
 * ("Overdue 3 h"). Only overdue ones: a job due soon is in the Today card. The scope is the Planner's:
 * the current contract's jobs and those tied to no contract.
 */
import { getCurrentAssignment } from '@/data/repositories/assignments'
import { listJobOrdersInScope } from '@/data/repositories/jobOrders'
import { getFirstPerson } from '@/data/repositories/persons'
import { MS_PER_DAY, momentEndMs, overdueSpan } from '@/domain/jobOrders'
import type { JobOrder } from '@/domain/types'
import { i18n } from '@/i18n'

import type { DashboardItem, DashboardItemsProvider, DashboardItemsQuery } from './statusProvider'

export function jobOrderHref(id: string): string {
  return `/planner/jobs/${encodeURIComponent(id)}`
}

function toItem(job: JobOrder, nowMs: number): DashboardItem {
  const span = overdueSpan(job, nowMs)
  const late = nowMs - momentEndMs(job.due)
  return {
    id: job.id,
    title: job.title || i18n.t('planner:detail.untitled'),
    source: 'jobOrder',
    daysLeft: -Math.max(1, Math.ceil(late / MS_PER_DAY)),
    statusLabel: span ? i18n.t('planner:health.overdue', { span: i18n.t(`planner:span.${span.unit}`, { count: span.count }) }) : i18n.t('planner:health.overdueNow'),
    href: jobOrderHref(job.id),
  }
}

export function createJobOrdersProvider(now: () => number = Date.now): DashboardItemsProvider {
  return {
    overdue: async (query: DashboardItemsQuery) => {
      const person = await getFirstPerson(query.db)
      if (!person) return []
      const assignment = await getCurrentAssignment(query.db, person.id)
      const nowMs = now()
      return (await listJobOrdersInScope(query.db, person.id, assignment?.id ?? null))
        .filter((job) => overdueSpan(job, nowMs) !== null)
        .map((job) => toItem(job, nowMs))
        .sort((a, b) => a.daysLeft - b.daysLeft)
    },
    expiringSoon: async () => [],
  }
}

export const jobOrdersProvider: DashboardItemsProvider = createJobOrdersProvider()
