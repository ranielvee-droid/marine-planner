/**
 * Pure helpers for the ship certificate screens: status words, the survey window line of a row, and the
 * "Needs attention" grouping (expired, expiring, a survey window open or missed).
 */
import type { StatusKind } from '@/design/components'
import type { CertificateStatus } from '@/domain/expiry'
import { type DueWindowRule, type SurveyWindow, attentionWindows, shipCertificateStatus, surveyWindows } from '@/domain/shipDue'
import { shipCertificateLabel } from '@/domain/shipPresets'
import type { ShipCertificate, Ymd } from '@/domain/types'

export type T = (key: string, options?: Record<string, unknown>) => string

export interface ShipCertEntry {
  cert: ShipCertificate
  label: string
  status: CertificateStatus
  windows: SurveyWindow[]
  /** The window the row talks about: open now, else missed, else the next to open. */
  window: SurveyWindow | null
  attention: boolean
}

/** Windows that need the officer: open now, or missed with nothing done since. */
function urgentWindow(windows: readonly SurveyWindow[]): SurveyWindow | null {
  const focus = attentionWindows(windows)
  return focus.find((w) => w.status === 'open') ?? focus.find((w) => w.status === 'missed') ?? null
}

/** The window a row mentions: open, else missed, else the next upcoming one. */
export function rowWindow(windows: readonly SurveyWindow[]): SurveyWindow | null {
  return urgentWindow(windows) ?? windows.find((w) => w.status === 'upcoming') ?? null
}

/** `rule`: the ship's due-soon rule (`settings.shipAlerts.dueSoon`); certificates use its long window. */
export function toEntry(cert: ShipCertificate, today: Ymd, rule: DueWindowRule, t: (key: string) => string): ShipCertEntry {
  const status = shipCertificateStatus(cert, today, rule)
  const windows = surveyWindows(cert, today)
  const health = status.status
  const attention = health === 'expired' || health === 'expiring_soon' || status.reason === 'missing_date' || status.reason === 'invalid_date' || urgentWindow(windows) !== null
  return { cert, label: shipCertificateLabel(cert, t), status, windows, window: rowWindow(windows), attention }
}

const HEALTH_RANK: Record<string, number> = { expired: 0, expiring_soon: 1 }

/**
 * "Needs attention" first (expired, expiring soon, no date, then a survey window open or missed), then
 * every other certificate in the repository's order (soonest expiry first, "No expiry" last).
 */
export function groupEntries(entries: readonly ShipCertEntry[]): { attention: ShipCertEntry[]; rest: ShipCertEntry[] } {
  const attention = entries
    .filter((e) => e.attention)
    .sort((a, b) => (HEALTH_RANK[a.status.status] ?? 2) - (HEALTH_RANK[b.status.status] ?? 2) || (a.status.daysLeft ?? Infinity) - (b.status.daysLeft ?? Infinity))
  return { attention, rest: entries.filter((e) => !e.attention) }
}

/** Status placard: Expired / Expiring soon / Valid / No expiry; a missing date reads "No date" (neutral). */
export function statusChip(status: CertificateStatus, t: T): { kind: StatusKind; label: string } {
  if (status.reason === 'missing_date' || status.reason === 'invalid_date') return { kind: 'neutral', label: t('ship-checks:certs.status.noDate') }
  return { kind: status.kind, label: t(`shipregister:certStatus.${status.status}`) }
}

/**
 * "Annual survey window open until 14 Mar 2027" and the like: neutral text beside the status. Returns the
 * i18n key (with its `date` placeholder) and the date, so the screen can set the date in the numeral face.
 */
export function windowLine(window: SurveyWindow): { key: string; date: Ymd } {
  const kind = window.intermediate ? 'intermediate' : 'annual'
  switch (window.status) {
    case 'open':
      return { key: `ship-checks:certs.window.open.${kind}`, date: window.closes }
    case 'missed':
      return { key: `ship-checks:certs.window.missed.${kind}`, date: window.closes }
    case 'upcoming':
      return { key: `ship-checks:certs.window.upcoming.${kind}`, date: window.opens }
    case 'done':
      return { key: `ship-checks:certs.window.done.${kind}`, date: window.doneDate ?? window.closes }
  }
}

/** The placard of one window in the detail's list: open (due), missed (overdue), done (OK), upcoming (neutral). */
export function windowChip(window: SurveyWindow, t: T): { kind: StatusKind; label: string } {
  const label = t(`shipregister:surveyStatus.${window.status}`)
  if (window.status === 'open') return { kind: 'due', label }
  if (window.status === 'missed') return { kind: 'overdue', label }
  if (window.status === 'done') return { kind: 'ok', label }
  return { kind: 'neutral', label }
}

/** One sentence under the placard. */
export function explainStatus(status: CertificateStatus, t: T, formatDate: (ymd: Ymd) => string): string {
  const date = status.dueDate ? formatDate(status.dueDate) : ''
  switch (status.reason) {
    case 'no_expiry':
      return t('ship-checks:certs.explain.noExpiry')
    case 'missing_date':
    case 'invalid_date':
      return t('ship-checks:certs.explain.noDate')
    case 'expired':
      return t('ship-checks:certs.explain.expired', { date, count: Math.abs(status.daysLeft ?? 0) })
    case 'due_today':
      return t('ship-checks:certs.explain.today')
    case 'alert_window':
    case 'six_month_rule':
      return t('ship-checks:certs.explain.soon', { date, count: status.daysLeft ?? 0 })
    case 'valid':
      return t('ship-checks:certs.explain.valid', { date, count: status.daysLeft ?? 0 })
  }
}

/** Counts for the hub summary. */
export function summaryCounts(entries: readonly ShipCertEntry[]): { expired: number; expiring: number; windowsOpen: number; total: number } {
  return {
    expired: entries.filter((e) => e.status.status === 'expired').length,
    expiring: entries.filter((e) => e.status.status === 'expiring_soon').length,
    windowsOpen: entries.filter((e) => e.windows.some((w) => w.status === 'open')).length,
    total: entries.length,
  }
}
