import type { Executor } from '@/data/repositories/_shared'
import { reportWarning } from '@/data/platform/errorReporting'

/** Wait this long after the last change before rescheduling (several fields saved in a row coalesce). */
export const RESCHEDULE_DELAY_MS = 1500

let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Re-plans the expiry notifications after a certificate was created, edited, renewed or deleted
 * (data contract §8). Debounced and fire-and-forget: it never throws into the screen.
 */
export function requestAlertsReschedule(db: Executor, delay: number = RESCHEDULE_DELAY_MS): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    import('@/data/platform/certificateAlerts')
      .then(({ rescheduleCertificateAlerts }) => rescheduleCertificateAlerts(db))
      .catch((err: unknown) => reportWarning(err, { source: 'certificates.alerts' }))
  }, delay)
}

/** Tests: drop a pending reschedule. */
export function cancelAlertsReschedule(): void {
  if (timer) clearTimeout(timer)
  timer = null
}
