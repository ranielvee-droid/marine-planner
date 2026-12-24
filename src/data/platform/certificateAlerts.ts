/**
 * Certificate expiry notifications (lead interpretation 6): one local notification per future
 * alert date (`domain/expiry.ts` `alertDates`) at `certificates.notifyHour` ship time.
 *
 * - Ids are stable numbers derived from the certificate id and the alert date, in a range of
 *   their own (`CERT_ALERT_ID_MIN`…`CERT_ALERT_ID_MAX`), so they never clash with the backup reminder.
 * - `rescheduleCertificateAlerts` cancels every pending alert in that range and schedules the
 *   current set: call it after a certificate is saved, renewed or deleted, after a restore, and
 *   when the `alerts`, `certificates` or `time` settings change. Cheap and idempotent.
 * - The text names only the document type ("Passport expires in 3 months"): never a number,
 *   a title or a person's name.
 * - Web: a no-op.
 * - Passes are serialised (`rescheduleCertificateAlerts`): they never overlap, and requests made
 *   during a pass share one follow-up pass. The total stays within `MAX_SCHEDULED_ALERTS`.
 * - The same pass also schedules the job order reminders (`jobOrderAlerts.ts`, their own id range), so
 *   every caller (boot, saves, settings, restore) re-plans both and the passes never overlap.
 * - It also schedules the warning before a breach of the rest rules (`restAlert.ts`, one id), first of all.
 * - The Phase 3 build also scheduled ship alerts (equipment, ship certificates, survey windows) in
 *   `RETIRED_SHIP_ALERT_ID_MIN`…`RETIRED_SHIP_ALERT_ID_MAX`. Those features were removed on 14 Dec 2026;
 *   every pass still cancels any pending alert in that range, so none fires after the update.
 */
import { LocalNotifications } from '@capacitor/local-notifications'
import type { Executor } from '@/data/repositories/_shared'
import { listActiveCertificates } from '@/data/repositories/certificates'
import { listJobOrdersWithReminders } from '@/data/repositories/jobOrders'
import { getAllSettings } from '@/data/repositories/settings'
import { getCertificatePreset } from '@/domain/certificatePresets'
import { type AlertDate, alertDates } from '@/domain/expiry'
import type { Certificate, Ymd } from '@/domain/types'
import { fnv1a, shipTimeToInstant } from './alertTime'
import { JOB_ALERT_KIND, type JobAlertTextBuilder, isJobOrderAlertId, makeJobAlertText, planJobOrderAlerts } from './jobOrderAlerts'

export { shipTimeToInstant } from './alertTime'
import { isNative } from './capacitor'
import { REST_ALERT_ID, type RestAlertTextBuilder, makeRestAlertText, planRestAlert } from './restAlert'
import { NOTIFICATION_SMALL_ICON, type NotificationPermission, ensureNotificationPermission } from './notifications'

export const CERT_ALERT_ID_MIN = 100_000_000
export const CERT_ALERT_ID_MAX = 1_999_999_999
/** Android keeps a few hundred alarms per app; the nearest ones are scheduled first. */
export const MAX_SCHEDULED_ALERTS = 200

/** Id range of the ship alerts the Phase 3 build scheduled (removed features; cancelled, never scheduled). */
export const RETIRED_SHIP_ALERT_ID_MIN = 2_000_000_000
export const RETIRED_SHIP_ALERT_ID_MAX = 2_147_483_647

export function isRetiredShipAlertId(id: number): boolean {
  return Number.isInteger(id) && id >= RETIRED_SHIP_ALERT_ID_MIN && id <= RETIRED_SHIP_ALERT_ID_MAX
}

/** Stable notification id for one alert of one certificate. */
export function certificateAlertId(certificateId: string, date: Ymd): number {
  return CERT_ALERT_ID_MIN + (fnv1a(`${certificateId}|${date}`) % (CERT_ALERT_ID_MAX - CERT_ALERT_ID_MIN + 1))
}

export function isCertificateAlertId(id: number): boolean {
  return Number.isInteger(id) && id >= CERT_ALERT_ID_MIN && id <= CERT_ALERT_ID_MAX
}


export interface AlertText {
  title: string
  body: string
}

/** Builds the text from the type label only. Default: i18next `certificates:notifications.*`. */
export type AlertTextBuilder = (input: { typeLabel: string; alert: AlertDate }) => AlertText

export interface PlannedAlert {
  id: number
  certificateId: string
  at: Date
  alert: AlertDate
  title: string
  body: string
}

export interface AlertPlanSettings {
  alerts: { monthsBefore: readonly number[]; onDay: boolean }
  certificates: { notifyHour: number }
  time: { zoneOffsetMinutes: number }
}

/**
 * Pure: every future alert (strictly after `now`) for the given records, soonest first, at most
 * `limit`. Superseded and "No expiry" records have none. Ids are unique within the plan.
 */
export function planCertificateAlerts(
  certs: readonly Certificate[],
  settings: AlertPlanSettings,
  now: Date,
  text: AlertTextBuilder,
  typeLabel: (cert: Certificate) => string,
  limit: number = MAX_SCHEDULED_ALERTS,
): PlannedAlert[] {
  const planned: PlannedAlert[] = []
  for (const cert of certs) {
    for (const alert of alertDates(cert, settings.alerts)) {
      const at = shipTimeToInstant(alert.date, settings.certificates.notifyHour, settings.time.zoneOffsetMinutes)
      if (!at || at.getTime() <= now.getTime()) continue
      const { title, body } = text({ typeLabel: typeLabel(cert), alert })
      planned.push({ id: certificateAlertId(cert.id, alert.date), certificateId: cert.id, at, alert, title, body })
    }
  }
  planned.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id)
  const used = new Set<number>()
  const out: PlannedAlert[] = []
  for (const p of planned) {
    if (out.length >= limit) break
    let id = p.id
    // A hash collision moves the later alert to the next free id.
    while (used.has(id)) id = id >= CERT_ALERT_ID_MAX ? CERT_ALERT_ID_MIN : id + 1
    used.add(id)
    out.push({ ...p, id })
  }
  return out
}

/** The parts of `LocalNotifications` used here (injectable for tests). */
export type LocalNotificationsApi = Pick<typeof LocalNotifications, 'schedule' | 'cancel' | 'getPending'>

export interface CertificateAlertDeps {
  notifications?: LocalNotificationsApi
  isNative?: () => boolean
  now?: () => Date
  /** Default `ensureNotificationPermission` (asks once on Android 13+). */
  permission?: () => Promise<NotificationPermission>
  text?: AlertTextBuilder
  /** Translated type label; default from the presets through i18next. */
  typeLabel?: (cert: Certificate) => string
  /** Job order reminder text; default `planner:notifications.*` through i18next. */
  jobText?: JobAlertTextBuilder
  /** Rest hours warning text; default `rest:notifications.*` through i18next. */
  restText?: RestAlertTextBuilder
}

export interface RescheduleResult {
  scheduled: number
  cancelled: number
  /** Why nothing was scheduled, when that is the case. */
  skipped?: 'web' | 'permission' | 'error'
}

async function i18nT(): Promise<(key: string, options?: Record<string, unknown>) => string> {
  const { i18n } = await import('@/i18n')
  return (key, options) => i18n.t(key, options ?? {})
}

/** Default text: "Passport expires in 3 months" / "… expires today" / revalidation variants. */
export function makeAlertText(t: (key: string, options?: Record<string, unknown>) => string): AlertTextBuilder {
  return ({ typeLabel, alert }) => {
    const reval = alert.dueKind === 'revalidation'
    const body =
      alert.months === null
        ? t(reval ? 'certificates:notifications.revalidationToday' : 'certificates:notifications.expiresToday', { label: typeLabel })
        : t(reval ? 'certificates:notifications.revalidationInMonths' : 'certificates:notifications.expiresInMonths', { label: typeLabel, count: alert.months })
    return { title: t('certificates:notifications.title'), body }
  }
}

/** Type label only: the custom label is the owner's own wording, the preset label is translated. */
function defaultTypeLabel(t: (key: string) => string): (cert: Certificate) => string {
  return (cert) => {
    const custom = cert.customType?.trim()
    if (custom) return custom.slice(0, 60)
    const preset = getCertificatePreset(cert.typeKey)
    return t(preset ? preset.labelKey : 'certificates:types.unknown')
  }
}

async function cancelPending(api: LocalNotificationsApi): Promise<number> {
  const pending = await api.getPending()
  const ids = pending.notifications.map((n) => n.id).filter((id) => isCertificateAlertId(id) || isRetiredShipAlertId(id) || isJobOrderAlertId(id) || id === REST_ALERT_ID)
  if (ids.length > 0) await api.cancel({ notifications: ids.map((id) => ({ id })) })
  return ids.length
}

/** Cancels every pending certificate alert, job order reminder and rest warning (and any left from the removed ship alerts). No-op on web. */
export async function cancelCertificateAlerts(deps: CertificateAlertDeps = {}): Promise<number> {
  if (!(deps.isNative ?? isNative)()) return 0
  try {
    return await cancelPending(deps.notifications ?? LocalNotifications)
  } catch {
    return 0
  }
}

interface ReadPlanDeps {
  now: () => Date
  text?: AlertTextBuilder
  typeLabel?: (cert: Certificate) => string
  jobText?: JobAlertTextBuilder
  restText?: RestAlertTextBuilder
}

/** One notification to schedule. */
interface Scheduled {
  id: number
  at: Date
  title: string
  body: string
  extra: Record<string, string>
  /** Minutes matter: also delivered while the phone sleeps. */
  whileIdle?: boolean
}

/**
 * Reads the active records, the job orders with a reminder and the settings, and plans every alert
 * (fresh each call). Job reminders are near and few, so they go first; documents fill the rest of
 * `MAX_SCHEDULED_ALERTS`.
 */
async function readPlan(db: Executor, deps: ReadPlanDeps): Promise<Scheduled[]> {
  const [certs, jobs, settings] = await Promise.all([listActiveCertificates(db), listJobOrdersWithReminders(db), getAllSettings(db)])
  const t = deps.text && deps.typeLabel && deps.jobText && deps.restText ? null : await i18nT()
  const now = deps.now()
  const rest = await planRestAlert(db, settings, now, deps.restText ?? makeRestAlertText(t ?? ((key) => key)))
  const jobAlerts = planJobOrderAlerts(jobs, settings, now, deps.jobText ?? makeJobAlertText(t ?? ((key) => key))).map((p) => ({
    id: p.id,
    at: p.at,
    title: p.title,
    body: p.body,
    extra: { kind: JOB_ALERT_KIND, jobOrderId: p.jobOrderId },
  }))
  const certAlerts = planCertificateAlerts(
    certs,
    settings,
    now,
    deps.text ?? makeAlertText(t ?? ((key) => key)),
    deps.typeLabel ?? defaultTypeLabel(t ?? ((key) => key)),
    MAX_SCHEDULED_ALERTS - jobAlerts.length - (rest ? 1 : 0),
  ).map((p) => ({ id: p.id, at: p.at, title: p.title, body: p.body, extra: { kind: 'certificate-alert', certificateId: p.certificateId } }))
  return [...(rest ? [{ ...rest, whileIdle: true }] : []), ...jobAlerts, ...certAlerts]
}

/** One full pass: plan, ask for permission if needed, re-plan, cancel, schedule. Never throws. */
async function reschedulePass(db: Executor, deps: CertificateAlertDeps): Promise<RescheduleResult> {
  if (!(deps.isNative ?? isNative)()) return { scheduled: 0, cancelled: 0, skipped: 'web' }
  const api = deps.notifications ?? LocalNotifications
  const planDeps: ReadPlanDeps = { now: deps.now ?? (() => new Date()), text: deps.text, typeLabel: deps.typeLabel, jobText: deps.jobText, restText: deps.restText }
  let cancelled = 0
  try {
    const first = await readPlan(db, planDeps)
    if (first.length === 0) {
      cancelled = await cancelPending(api)
      return { scheduled: 0, cancelled }
    }
    const permission = await (deps.permission ?? ensureNotificationPermission)()
    if (permission !== 'granted') {
      cancelled = await cancelPending(api)
      return { scheduled: 0, cancelled, skipped: 'permission' }
    }
    // The permission dialog may have stayed open for a long time: plan again from what is stored
    // now, so a record deleted or edited meanwhile is not scheduled from a stale plan.
    const plan = await readPlan(db, planDeps)
    cancelled = await cancelPending(api)
    if (plan.length === 0) return { scheduled: 0, cancelled }
    await api.schedule({
      notifications: plan.map((p) => ({
        id: p.id,
        title: p.title,
        body: p.body,
        // Inexact on purpose, like the backup reminder: a day-level alert does not justify the exact-alarm
        // permission. The plugin defaults isExactNotification to true, which on Android 12+ opens the
        // "Alarms & reminders" settings screen; the manifest also removes SCHEDULE_EXACT_ALARM.
        schedule: { at: p.at, allowWhileIdle: p.whileIdle ?? false },
        isExactNotification: false,
        smallIcon: NOTIFICATION_SMALL_ICON,
        autoCancel: true,
        extra: p.extra,
      })),
    })
    return { scheduled: plan.length, cancelled }
  } catch {
    return { scheduled: 0, cancelled, skipped: 'error' }
  }
}

/** The pass running now, if any. */
let activePass: Promise<RescheduleResult> | null = null
/** The one follow-up pass waiting for `activePass`; later requests join it (latest arguments win). */
let queuedPass: { db: Executor; deps: CertificateAlertDeps; promise: Promise<RescheduleResult> } | null = null

function launchPass(db: Executor, deps: CertificateAlertDeps): Promise<RescheduleResult> {
  const pass = reschedulePass(db, deps).catch((): RescheduleResult => ({ scheduled: 0, cancelled: 0, skipped: 'error' }))
  activePass = pass
  void pass.then(() => {
    if (activePass === pass) activePass = null
  })
  return pass
}

/**
 * Cancels and re-schedules all certificate alerts from the database. Never throws: failures
 * come back as `skipped: 'error'` (alerts are a convenience; the register itself shows status).
 *
 * Passes never overlap: a call made while one runs waits for it, and every call made meanwhile
 * shares one follow-up pass (which reads the database afresh), so the last plan always wins.
 * The records are read again after the permission prompt, so a pass that waited on the dialog
 * does not schedule what was deleted in the meantime.
 */
export function rescheduleCertificateAlerts(db: Executor, deps: CertificateAlertDeps = {}): Promise<RescheduleResult> {
  if (queuedPass) {
    queuedPass.db = db
    queuedPass.deps = deps
    return queuedPass.promise
  }
  const running = activePass
  if (!running) return launchPass(db, deps)
  const slot: { db: Executor; deps: CertificateAlertDeps; promise: Promise<RescheduleResult> } = { db, deps, promise: running }
  slot.promise = running.then(() => {
    if (queuedPass === slot) queuedPass = null
    return launchPass(slot.db, slot.deps)
  })
  queuedPass = slot
  return slot.promise
}

/** Resolves once no reschedule pass is running or queued (tests, shutdown). */
export async function settleCertificateAlerts(): Promise<void> {
  while (activePass || queuedPass) await (queuedPass?.promise ?? activePass)
}

/** Tests: forget the pass state. */
export function resetCertificateAlertsScheduler(): void {
  activePass = null
  queuedPass = null
}
