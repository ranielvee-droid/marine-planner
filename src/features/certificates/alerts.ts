import { cancelAlertsRescheduleRequest, requestAlertsReschedule as request } from '@/data/platform/alertsRescheduler'
import type { Executor } from '@/data/repositories/_shared'

/**
 * Re-plans the expiry notifications after a certificate was created, edited, renewed or deleted
 * (data contract §8), through the app's one debounced rescheduler, so a register save and a
 * settings change in the same moment coalesce into one pass. Fire and forget: it never throws.
 */
export function requestAlertsReschedule(db: Executor): void {
  request(db)
}

/** Tests: drop a pending reschedule. */
export function cancelAlertsReschedule(): void {
  cancelAlertsRescheduleRequest()
}
