/**
 * Job order reminders (schema v5): one local notification per job order that has a reminder, at the
 * reminder time (`domain/jobOrders.ts` `reminderAt`).
 *
 * - Ids are stable numbers derived from the job id and the reminder time, in a range of their own
 *   (`JOB_ALERT_ID_MIN`…`JOB_ALERT_ID_MAX`), apart from the backup reminder (7001), the document alerts
 *   (100 000 000 and up) and the retired ship alerts.
 * - The text is the job's title only, never its details, notes or who gave it.
 * - Planning is pure (`planJobOrderAlerts`). Scheduling runs inside the document alerts' serialised pass
 *   (`rescheduleCertificateAlerts`, reached through `requestAlertsReschedule`), so the two never
 *   overlap, the permission is asked once, and boot and restore re-plan both.
 * - A tap opens `/planner/jobs/<id>` (`jobOrderTapPath`).
 */
import { reminderAt } from '@/domain/jobOrders'
import type { JobOrder } from '@/domain/types'
import { fnv1a } from './alertTime'

export const JOB_ALERT_ID_MIN = 10_000_000
export const JOB_ALERT_ID_MAX = 99_999_999
/** Reminders beyond this many are left for a later pass (the nearest are scheduled first). */
export const MAX_JOB_ALERTS = 100
/** `extra.kind` of a job order reminder. */
export const JOB_ALERT_KIND = 'job-order-reminder'

export function jobOrderAlertId(jobId: string, atIso: string): number {
  return JOB_ALERT_ID_MIN + (fnv1a(`${jobId}|${atIso}`) % (JOB_ALERT_ID_MAX - JOB_ALERT_ID_MIN + 1))
}

export function isJobOrderAlertId(id: number): boolean {
  return Number.isInteger(id) && id >= JOB_ALERT_ID_MIN && id <= JOB_ALERT_ID_MAX
}

export interface JobAlertText {
  title: string
  body: string
}

/** Builds the text from the title only. */
export type JobAlertTextBuilder = (input: { title: string }) => JobAlertText

/** Default text: the app's reminder heading and the job's title. */
export function makeJobAlertText(t: (key: string, options?: Record<string, unknown>) => string): JobAlertTextBuilder {
  return ({ title }) => ({ title: t('planner:notifications.title'), body: title.trim().slice(0, 120) || t('planner:notifications.untitled') })
}

export interface PlannedJobAlert {
  id: number
  jobOrderId: string
  at: Date
  title: string
  body: string
}

/**
 * Pure: the reminder of every job order that has one and is not done, strictly after `now`, soonest
 * first, at most `limit`. Ids are unique within the plan.
 */
export function planJobOrderAlerts(
  jobs: readonly JobOrder[],
  settings: { certificates: { notifyHour: number } },
  now: Date,
  text: JobAlertTextBuilder,
  limit: number = MAX_JOB_ALERTS,
): PlannedJobAlert[] {
  const planned: PlannedJobAlert[] = []
  for (const job of jobs) {
    const at = reminderAt(job, settings.certificates.notifyHour)
    if (!at || at.getTime() <= now.getTime()) continue
    const { title, body } = text({ title: job.title })
    planned.push({ id: jobOrderAlertId(job.id, at.toISOString()), jobOrderId: job.id, at, title, body })
  }
  planned.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id)
  const used = new Set<number>()
  const out: PlannedJobAlert[] = []
  for (const p of planned) {
    if (out.length >= limit) break
    let id = p.id
    while (used.has(id)) id = id >= JOB_ALERT_ID_MAX ? JOB_ALERT_ID_MIN : id + 1
    used.add(id)
    out.push({ ...p, id })
  }
  return out
}

const JOB_ID = /^[A-Za-z0-9_-]{1,64}$/

/** The route a tapped job order reminder opens, or null when the notification is not one. */
export function jobOrderTapPath(extra: unknown): string | null {
  if (!extra || typeof extra !== 'object') return null
  const id = (extra as Record<string, unknown>).jobOrderId
  if (typeof id !== 'string' || !JOB_ID.test(id)) return null
  return `/planner/jobs/${encodeURIComponent(id)}`
}
