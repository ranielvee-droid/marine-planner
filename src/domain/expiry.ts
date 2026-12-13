/**
 * Certificate expiry engine (pure; brief §6.1 b, lead interpretations 1–3).
 *
 * All arithmetic is on calendar dates (`YYYY-MM-DD`) in ship time: callers pass "today" as the
 * ship's date (`todayYmd(settings.time.zoneOffsetMinutes)` from `@/lib/dates`).
 *
 * Rules
 * - The "due date" is the expiry date, or the revalidation / refresher date when that comes first.
 * - `expired` from the day after the due date; the due date itself is `expiring_soon` (daysLeft 0).
 * - `expiring_soon` from the start of the widest alert window (`alerts.monthsBefore`, default
 *   [6, 3, 1]). Passports and visas (`followsSixMonthRule`) are also `expiring_soon` from 6
 *   months before, whatever the windows.
 * - "No expiry" is always valid (`no_expiry`, kind ok, revalidation ignored). Records without a due
 *   date that are not "No expiry" are `no_expiry` with reason `missing_date` and kind neutral.
 * - Superseded (renewed) records get the computed status but no alerts, and are left out of
 *   "documents for next contract" and the dashboard.
 *
 * Status kinds (`domain/status.ts`): valid → ok, expiring_soon → due, expired → overdue,
 * no_expiry → ok ("always valid"); a missing or unreadable date → neutral.
 * The kit (`src/design/components/certificateStatus.ts`) spells the same four statuses in
 * camelCase; `toKitHealth` / `toKitWorkflow` convert.
 */
import { followsSixMonthRule } from './certificatePresets'
import { type StatusKind, activeWindow, normalizeWindows } from './status'
import type { Certificate, CertificateWorkflow, Ymd } from './types'
import { addMonthsYmd, compareYmd, diffDaysYmd, isValidYmd } from './ymd'

export type CertificateComputedStatus = 'valid' | 'expiring_soon' | 'expired' | 'no_expiry'

export const CERTIFICATE_STATUSES: readonly CertificateComputedStatus[] = ['expired', 'expiring_soon', 'valid', 'no_expiry']

/**
 * Why a status was given (stable codes; the UI maps them to text).
 * - `no_expiry`      "No expiry" is set
 * - `missing_date`   no expiry date entered (and not "No expiry")
 * - `invalid_date`   a stored date is not a calendar date
 * - `expired`        the due date has passed
 * - `due_today`      the due date is today
 * - `alert_window`   inside one of the alert windows
 * - `six_month_rule` inside 6 months of expiry for a passport or visa, outside the alert windows
 * - `valid`          beyond every window
 */
export type CertificateStatusReason =
  | 'no_expiry'
  | 'missing_date'
  | 'invalid_date'
  | 'expired'
  | 'due_today'
  | 'alert_window'
  | 'six_month_rule'
  | 'valid'

/** The fields the engine reads. */
export type ExpiryInput = Pick<Certificate, 'typeKey' | 'customType' | 'category' | 'expiryDate' | 'noExpiry' | 'revalidationDate' | 'supersededById'> &
  Partial<Pick<Certificate, 'workflow'>>

/** The `alerts` setting: `{ monthsBefore: [6, 3, 1], onDay: true }`. */
export interface AlertSettings {
  monthsBefore: readonly number[]
  onDay: boolean
}

export interface CertificateStatus {
  status: CertificateComputedStatus
  /** Status token for `<StatusChip kind>`. */
  kind: StatusKind
  reason: CertificateStatusReason
  /** Days from today to the due date (negative once expired); null without a due date. */
  daysLeft: number | null
  /** Expiry date, or the revalidation date when that is earlier. */
  dueDate: Ymd | null
  dueKind: 'expiry' | 'revalidation' | null
  /** The tightest alert window already entered (months), e.g. 1; null outside the windows. */
  windowMonths: number | null
  /** The next alert date on or after today; null when none is left (or the record is superseded). */
  nextAlertDate: Ymd | null
  superseded: boolean
  workflow: CertificateWorkflow
}

export interface AlertDate {
  date: Ymd
  /** Months before the due date, or null for the alert on the day itself. */
  months: number | null
  /** What falls due on `dueDate`. */
  dueKind: 'expiry' | 'revalidation'
  dueDate: Ymd
}

/** Map a computed status to the app-wide status token ("No expiry" is always valid: ok). */
export function statusKindOf(status: CertificateComputedStatus): StatusKind {
  switch (status) {
    case 'valid':
      return 'ok'
    case 'expiring_soon':
      return 'due'
    case 'expired':
      return 'overdue'
    case 'no_expiry':
      return 'ok'
  }
}

/** The kit's spelling (`CertificateHealth` in `src/design/components/certificateStatus.ts`). */
export type KitCertificateHealth = 'expired' | 'expiringSoon' | 'valid' | 'noExpiry'

export function toKitHealth(status: CertificateComputedStatus): KitCertificateHealth {
  switch (status) {
    case 'expiring_soon':
      return 'expiringSoon'
    case 'no_expiry':
      return 'noExpiry'
    default:
      return status
  }
}

/** The kit's workflow tag (`CertificateWorkflow` in the kit), or null for 'none'. */
export function toKitWorkflow(workflow: CertificateWorkflow): 'inRenewal' | 'submittedToAgency' | null {
  return workflow === 'in_renewal' ? 'inRenewal' : workflow === 'submitted_to_agency' ? 'submittedToAgency' : null
}

/**
 * Expiry or revalidation, whichever comes first. Null for "No expiry" or no usable date, and also
 * when an expiry date is entered but is not a calendar date: the revalidation date alone must not
 * hide a broken expiry (`certificateStatus` then reports `invalid_date`).
 */
export function certificateDueDate(cert: ExpiryInput): { date: Ymd; kind: 'expiry' | 'revalidation' } | null {
  if (cert.noExpiry) return null
  if (cert.expiryDate != null && cert.expiryDate !== '' && !isValidYmd(cert.expiryDate)) return null
  const expiry = isValidYmd(cert.expiryDate) ? cert.expiryDate : null
  const revalidation = isValidYmd(cert.revalidationDate) ? cert.revalidationDate : null
  if (expiry && revalidation) return compareYmd(revalidation, expiry) < 0 ? { date: revalidation, kind: 'revalidation' } : { date: expiry, kind: 'expiry' }
  if (expiry) return { date: expiry, kind: 'expiry' }
  if (revalidation) return { date: revalidation, kind: 'revalidation' }
  return null
}

/** Alert windows for one record: the setting's windows, plus 6 months under the 6-month rule. */
export function windowsFor(cert: ExpiryInput, alerts: Pick<AlertSettings, 'monthsBefore'>): number[] {
  const base = normalizeWindows([...alerts.monthsBefore])
  return followsSixMonthRule(cert) ? normalizeWindows([...base, 6]) : base
}

/**
 * Every alert date of a record, oldest first: one per window (due date minus N months, clamped to
 * month ends like `addMonthsYmd`) and the due date itself when `alerts.onDay`. Empty for "No
 * expiry", missing dates and superseded records.
 */
export function alertDates(cert: ExpiryInput, alerts: AlertSettings): AlertDate[] {
  if (cert.supersededById) return []
  const due = certificateDueDate(cert)
  if (!due) return []
  const byDate = new Map<Ymd, AlertDate>()
  // Widest window first so that, if two windows land on one date, the wider one is kept.
  for (const months of windowsFor(cert, alerts).reverse()) {
    const date = addMonthsYmd(due.date, -months)
    if (date && !byDate.has(date)) byDate.set(date, { date, months, dueKind: due.kind, dueDate: due.date })
  }
  if (alerts.onDay && !byDate.has(due.date)) byDate.set(due.date, { date: due.date, months: null, dueKind: due.kind, dueDate: due.date })
  return [...byDate.values()].sort((a, b) => compareYmd(a.date, b.date))
}

export function certificateStatus(cert: ExpiryInput, today: Ymd, alerts: AlertSettings): CertificateStatus {
  const superseded = Boolean(cert.supersededById)
  const workflow = cert.workflow ?? 'none'
  const base = { superseded, workflow, windowMonths: null, nextAlertDate: null }
  if (cert.noExpiry) return { ...base, status: 'no_expiry', kind: 'ok', reason: 'no_expiry', daysLeft: null, dueDate: null, dueKind: null }
  const due = certificateDueDate(cert)
  if (!due || !isValidYmd(today)) {
    const hasBadDate = (cert.expiryDate != null && cert.expiryDate !== '' && !isValidYmd(cert.expiryDate)) || !isValidYmd(today)
    return { ...base, status: 'no_expiry', kind: 'neutral', reason: hasBadDate ? 'invalid_date' : 'missing_date', daysLeft: null, dueDate: null, dueKind: null }
  }
  const daysLeft = diffDaysYmd(due.date, today) ?? 0
  const next = superseded ? null : (alertDates(cert, alerts).find((a) => compareYmd(a.date, today) >= 0)?.date ?? null)
  const common = { ...base, daysLeft, dueDate: due.date, dueKind: due.kind, nextAlertDate: next }
  if (daysLeft < 0) return { ...common, status: 'expired', kind: 'overdue', reason: 'expired' }
  const general = activeWindow(due.date, today, alerts.monthsBefore)
  if (daysLeft === 0) return { ...common, status: 'expiring_soon', kind: 'due', reason: 'due_today', windowMonths: general ?? activeWindow(due.date, today, windowsFor(cert, alerts)) }
  if (general !== null) return { ...common, status: 'expiring_soon', kind: 'due', reason: 'alert_window', windowMonths: general }
  const withRule = activeWindow(due.date, today, windowsFor(cert, alerts))
  if (withRule !== null) return { ...common, status: 'expiring_soon', kind: 'due', reason: 'six_month_rule', windowMonths: withRule }
  return { ...common, status: 'valid', kind: 'ok', reason: 'valid' }
}

/**
 * Why a record fails the "Documents for next contract" check.
 * - `expired`             already past its due date today
 * - `expires_before`      due before the reference date (planned sign-off or next joining)
 * - `six_month_rule`      passport / visa with under 6 months left at the reference date
 * - `missing_date`        no expiry date entered (and not "No expiry")
 */
export type NextContractReason = 'expired' | 'expires_before' | 'six_month_rule' | 'missing_date'

export interface NextContractIssue<C extends ExpiryInput = ExpiryInput> {
  certificate: C
  reason: NextContractReason
  dueDate: Ymd | null
  dueKind: 'expiry' | 'revalidation' | null
  /**
   * How many days short the record falls: reference date − due date, or for the 6-month rule
   * (reference date + 6 months) − due date. Positive; null without a date.
   */
  daysShort: number | null
}

export interface NextContractOptions {
  /** Today (ship's date); lets already-expired records report `expired`. */
  today?: Ymd
  /** Report records without an expiry date (default true). */
  includeMissingDates?: boolean
}

/**
 * Records that will not last until `until` (the planned sign-off of the current contract, or the
 * target joining date of the next one). A record valid on `until` itself passes. Passports and
 * visas need 6 calendar months left at `until`. "No expiry" and superseded records always pass.
 * Sorted soonest due first, undated last.
 */
export function documentsForNextContract<C extends ExpiryInput>(certs: readonly C[], until: Ymd, options: NextContractOptions = {}): NextContractIssue<C>[] {
  if (!isValidYmd(until)) return []
  const includeMissing = options.includeMissingDates ?? true
  const issues: NextContractIssue<C>[] = []
  for (const certificate of certs) {
    if (certificate.supersededById || certificate.noExpiry) continue
    const due = certificateDueDate(certificate)
    if (!due) {
      if (includeMissing) issues.push({ certificate, reason: 'missing_date', dueDate: null, dueKind: null, daysShort: null })
      continue
    }
    const daysShort = diffDaysYmd(until, due.date)
    const issue = { certificate, dueDate: due.date, dueKind: due.kind, daysShort }
    if (options.today && isValidYmd(options.today) && compareYmd(due.date, options.today) < 0) issues.push({ ...issue, reason: 'expired' })
    else if (compareYmd(due.date, until) < 0) issues.push({ ...issue, reason: 'expires_before' })
    else if (followsSixMonthRule(certificate)) {
      const needed = addMonthsYmd(until, 6)
      if (needed && compareYmd(due.date, needed) < 0) issues.push({ ...issue, reason: 'six_month_rule', daysShort: diffDaysYmd(needed, due.date) })
    }
  }
  return issues.sort((a, b) => {
    if (a.dueDate === null || b.dueDate === null) return a.dueDate === b.dueDate ? 0 : a.dueDate === null ? 1 : -1
    return compareYmd(a.dueDate, b.dueDate)
  })
}

/** Sort weight for lists: expired, then expiring soon, then valid, then no expiry. */
export function certificateStatusRank(status: CertificateComputedStatus): number {
  return CERTIFICATE_STATUSES.indexOf(status)
}
