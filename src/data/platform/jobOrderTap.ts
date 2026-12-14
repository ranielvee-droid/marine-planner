/**
 * Where a tapped job order reminder goes (`extra.jobOrderId`, set by `jobOrderAlerts.ts`). Kept apart so
 * the boot code's tap listener does not pull in the reminder planner.
 */
const JOB_ID = /^[A-Za-z0-9_-]{1,64}$/

/** `/planner/jobs/<id>` for a job order reminder; null for any other notification. */
export function jobOrderTapPath(extra: unknown): string | null {
  if (!extra || typeof extra !== 'object') return null
  const id = (extra as Record<string, unknown>).jobOrderId
  if (typeof id !== 'string' || !JOB_ID.test(id)) return null
  return `/planner/jobs/${encodeURIComponent(id)}`
}
