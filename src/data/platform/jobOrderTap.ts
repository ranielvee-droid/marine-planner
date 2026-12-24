/**
 * Where a tapped Planner notification goes: a job order reminder (`extra.jobOrderId`, set by `jobOrderAlerts.ts`)
 * or the rest hours warning (`extra.kind`, set by `restAlert.ts`). Kept apart so the boot code's tap listener does
 * not pull in the planners of these alerts.
 */

/** `extra.kind` of the rest hours warning. */
export const REST_ALERT_KIND = 'rest-alert'

const JOB_ID = /^[A-Za-z0-9_-]{1,64}$/

/** `/planner/jobs/<id>` for a job order reminder; null for any other notification. */
export function jobOrderTapPath(extra: unknown): string | null {
  if (!extra || typeof extra !== 'object') return null
  const id = (extra as Record<string, unknown>).jobOrderId
  if (typeof id !== 'string' || !JOB_ID.test(id)) return null
  return `/planner/jobs/${encodeURIComponent(id)}`
}

/** `/planner/rest` for the rest hours warning; null for any other notification. */
export function restTapPath(extra: unknown): string | null {
  return extra !== null && typeof extra === 'object' && (extra as Record<string, unknown>).kind === REST_ALERT_KIND ? '/planner/rest' : null
}
