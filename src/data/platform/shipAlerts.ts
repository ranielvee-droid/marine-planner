/**
 * Ship alerts (Phase 3, lead interpretation 5): local notifications for the current ship's
 * equipment dues, ship certificate expiry and survey-window openings.
 *
 * - The ship's own "due soon" rule (lead decision 9, `shipAlerts.dueSoon`): services repeating every
 *   12 months or less alert `shortIntervalMonths` before the date, longer intervals, fixed expiry
 *   dates and ship certificates `longMonths` before it, and every one on the day itself, at
 *   `certificates.notifyHour` ship time. Survey windows alert on their opening date.
 *   Switches: `shipAlerts.equipment`, `shipAlerts.certificates`, `shipAlerts.surveyWindows`.
 * - Ids live in their own range (`SHIP_ALERT_ID_MIN`…`SHIP_ALERT_ID_MAX`), apart from certificate
 *   alerts and the backup reminder, unique within a plan.
 * - The text names the equipment type and what falls due, or the certificate name: never a serial
 *   number, a location or a person ("Liferaft service due in 1 month", "Safety Equipment survey
 *   window opens today").
 * - Equipment flagged out of service or landed for service raises no alerts.
 * - Scheduling: this module only plans. The one serialised pass in `./certificateAlerts.ts`
 *   (`rescheduleCertificateAlerts`, alias `rescheduleAllAlerts`) cancels and schedules both ranges.
 *   Call `requestAlertsReschedule(db)` (`./alertsRescheduler`) after any ship record is saved.
 */
import { getDueKindInfo, getShipCertificatePreset, lsaTypeLabel } from '@/domain/shipPresets'
import { DEFAULT_SHIP_DUE_SOON, type ShipDueSoon, dueAlertDates, shipCertificateAlertDates, surveyWindows } from '@/domain/shipDue'
import type { LsaDueKind, Ymd } from '@/domain/types'
import { compareYmd } from '@/domain/ymd'
import type { ShipRegisterSnapshot } from '@/data/ship/register'
import { shipCertificateHref, shipEquipmentHref } from '@/data/ship/register'
import { fnv1a, shipTimeToInstant } from './alertTime'

export const SHIP_ALERT_ID_MIN = 2_000_000_000
export const SHIP_ALERT_ID_MAX = 2_147_483_647
export const MAX_SHIP_ALERTS = 200

/** Stable notification id for one alert of one ship record (`key` = 'due:<id>' | 'cert:<id>' | 'survey:<id>:<n>'). */
export function shipAlertId(key: string, date: Ymd): number {
  return SHIP_ALERT_ID_MIN + (fnv1a(`${key}|${date}`) % (SHIP_ALERT_ID_MAX - SHIP_ALERT_ID_MIN + 1))
}

export function isShipAlertId(id: number): boolean {
  return Number.isInteger(id) && id >= SHIP_ALERT_ID_MIN && id <= SHIP_ALERT_ID_MAX
}

export type ShipAlertTextInput =
  | { kind: 'equipment'; itemLabel: string; dueKind: LsaDueKind; customLabel: string | null; expires: boolean; months: number | null }
  | { kind: 'certificate'; label: string; months: number | null }
  | { kind: 'survey'; label: string; intermediate: boolean }

export type ShipAlertTextBuilder = (input: ShipAlertTextInput) => { title: string; body: string }

export interface PlannedShipAlert {
  id: number
  /** 'due:<dueId>' | 'cert:<certId>' | 'survey:<certId>:<index>'. */
  key: string
  kind: ShipAlertTextInput['kind']
  date: Ymd
  at: Date
  title: string
  body: string
  /** In-app route a tap opens. */
  href: string
}

export interface ShipAlertPlanSettings {
  certificates: { notifyHour: number }
  time: { zoneOffsetMinutes: number }
  /** `dueSoon` defaults to 1 month (intervals of 12 months or less) and 3 months (the rest). */
  shipAlerts: { equipment: boolean; certificates: boolean; surveyWindows: boolean; dueSoon?: ShipDueSoon }
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/** Labels are cut to 60 characters (the owner's own text can be long). */
const short = (text: string): string => text.trim().slice(0, 60)

/** Default text from `shipregister:notifications.*`. */
export function makeShipAlertText(t: Translate): ShipAlertTextBuilder {
  return (input) => {
    if (input.kind === 'survey') {
      return {
        title: t('shipregister:notifications.titleSurvey'),
        body: t(input.intermediate ? 'shipregister:notifications.intermediateOpensToday' : 'shipregister:notifications.surveyOpensToday', { label: input.label }),
      }
    }
    if (input.kind === 'certificate') {
      const body =
        input.months === null
          ? t('shipregister:notifications.expiresToday', { label: input.label })
          : t('shipregister:notifications.expiresInMonths', { label: input.label, count: input.months })
      return { title: t('shipregister:notifications.titleCertificate'), body }
    }
    // "Liferaft service", "EPIRB battery", "Hand flare" (plain expiry), or the custom due label.
    const what = input.customLabel?.trim()
      ? short(input.customLabel)
      : input.dueKind === 'expiry' || input.dueKind === 'custom'
        ? ''
        : t(`shipregister:notificationKinds.${input.dueKind}`)
    const label = what ? t('shipregister:notifications.itemDue', { item: input.itemLabel, due: what }).trim() : input.itemLabel
    const body = input.expires
      ? input.months === null
        ? t('shipregister:notifications.expiresToday', { label })
        : t('shipregister:notifications.expiresInMonths', { label, count: input.months })
      : input.months === null
        ? t('shipregister:notifications.dueToday', { label })
        : t('shipregister:notifications.dueInMonths', { label, count: input.months })
    return { title: t('shipregister:notifications.titleEquipment'), body }
  }
}

/**
 * Pure: every future ship alert (strictly after `now`), soonest first, at most `limit`, with ids
 * unique within the plan. Respects the three `shipAlerts` switches.
 */
export function planShipAlerts(
  register: Pick<ShipRegisterSnapshot, 'items' | 'certificates'>,
  settings: ShipAlertPlanSettings,
  now: Date,
  text: ShipAlertTextBuilder,
  /** Translates preset labels (equipment types, certificate names). */
  label: Translate = (key) => key,
  limit: number = MAX_SHIP_ALERTS,
): PlannedShipAlert[] {
  const planned: Array<Omit<PlannedShipAlert, 'title' | 'body'> & { input: ShipAlertTextInput }> = []
  const rule = settings.shipAlerts.dueSoon ?? DEFAULT_SHIP_DUE_SOON
  const at = (date: Ymd): Date | null => {
    const instant = shipTimeToInstant(date, settings.certificates.notifyHour, settings.time.zoneOffsetMinutes)
    return instant && instant.getTime() > now.getTime() ? instant : null
  }
  if (settings.shipAlerts.equipment) {
    for (const { item, dues } of register.items) {
      if (item.statusOverride !== 'none') continue
      const itemLabel = short(lsaTypeLabel(item, (k) => label(k)))
      for (const due of dues) {
        for (const alert of dueAlertDates(due, rule)) {
          const when = at(alert.date)
          if (!when) continue
          const key = `due:${due.id}`
          planned.push({
            id: shipAlertId(key, alert.date),
            key,
            kind: 'equipment',
            date: alert.date,
            at: when,
            href: shipEquipmentHref(item.id),
            input: { kind: 'equipment', itemLabel, dueKind: due.kind, customLabel: due.customLabel, expires: getDueKindInfo(due.kind)?.expires ?? false, months: alert.months },
          })
        }
      }
    }
  }
  for (const cert of register.certificates) {
    const custom = cert.customName?.trim()
    const preset = getShipCertificatePreset(cert.typeKey)
    const certLabel = short(custom ? custom : label(preset ? preset.labelKey : 'shipregister:certTypes.unknown'))
    if (settings.shipAlerts.certificates) {
      for (const alert of shipCertificateAlertDates(cert, rule)) {
        const when = at(alert.date)
        if (!when) continue
        const key = `cert:${cert.id}`
        planned.push({ id: shipAlertId(key, alert.date), key, kind: 'certificate', date: alert.date, at: when, href: shipCertificateHref(cert.id), input: { kind: 'certificate', label: certLabel, months: alert.months } })
      }
    }
    if (settings.shipAlerts.surveyWindows) {
      const today = new Date(now.getTime() + settings.time.zoneOffsetMinutes * 60_000).toISOString().slice(0, 10)
      for (const w of surveyWindows(cert, today)) {
        if (w.doneDate || compareYmd(w.opens, today) < 0) continue
        const when = at(w.opens)
        if (!when) continue
        const key = `survey:${cert.id}:${w.index}`
        planned.push({ id: shipAlertId(key, w.opens), key, kind: 'survey', date: w.opens, at: when, href: shipCertificateHref(cert.id), input: { kind: 'survey', label: certLabel, intermediate: w.intermediate } })
      }
    }
  }
  planned.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id)
  const used = new Set<number>()
  const out: PlannedShipAlert[] = []
  for (const p of planned) {
    if (out.length >= limit) break
    let id = p.id
    // A hash collision moves the later alert to the next free id.
    while (used.has(id)) id = id >= SHIP_ALERT_ID_MAX ? SHIP_ALERT_ID_MIN : id + 1
    used.add(id)
    const { input, ...rest } = p
    out.push({ ...rest, id, ...text(input) })
  }
  return out
}
