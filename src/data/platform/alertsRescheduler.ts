/**
 * Debounced, lazy trigger for `rescheduleCertificateAlerts` (data contract §8). Kept apart from
 * `certificateAlerts.ts` so callers in the main bundle (the settings provider) do not pull in the
 * notifications plugin, the certificate repository and i18n text building up front.
 *
 * The same pass plans the ship alerts (Phase 3): call it after any ship record is saved too.
 * Serialisation and coalescing of the passes themselves live in `rescheduleCertificateAlerts`.
 */
import type { Executor } from '@/data/repositories/_shared'
import type { SettingKey } from '@/domain/settings'
import { reportWarning } from './errorReporting'

/** Settings whose change re-plans the expiry notifications. */
export const ALERT_SETTING_KEYS: readonly SettingKey[] = ['alerts', 'time', 'certificates', 'shipAlerts']

export function isAlertSettingKey(key: string): boolean {
  return (ALERT_SETTING_KEYS as readonly string[]).includes(key)
}

/** Wait this long after the last request (several fields saved in a row coalesce). */
export const ALERTS_RESCHEDULE_DELAY_MS = 1500

type Loader = () => Promise<{ rescheduleCertificateAlerts: (db: Executor) => Promise<unknown> }>
const defaultLoader: Loader = () => import('./certificateAlerts')

let timer: ReturnType<typeof setTimeout> | null = null

/** Re-plans the alerts once requests stop for `delayMs`. Fire and forget; never throws. */
export function requestAlertsReschedule(db: Executor, delayMs: number = ALERTS_RESCHEDULE_DELAY_MS, load: Loader = defaultLoader): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    load()
      .then(({ rescheduleCertificateAlerts }) => rescheduleCertificateAlerts(db))
      .catch((err: unknown) => reportWarning(err, { source: 'certificates.alerts' }))
  }, delayMs)
}

/** Tests: drop a pending request. */
export function cancelAlertsRescheduleRequest(): void {
  if (timer) clearTimeout(timer)
  timer = null
}
