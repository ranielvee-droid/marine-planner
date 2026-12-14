/**
 * Due-date engine for the ship's register (Phase 3, lead interpretations 1, 3 and 4). Pure.
 *
 * All dates are ship-time `Ymd`: callers pass "today" as the ship's date
 * (`todayYmd(settings.time.zoneOffsetMinutes)` from `@/lib/dates`).
 *
 * "Due soon" rule (lead decision 9): pass the `shipAlerts.dueSoon` setting
 * (`{ shortIntervalMonths: 1, longMonths: 3 }`, `ShipDueSoon`). Services repeating every 12 months
 * or less turn "due soon" `shortIntervalMonths` before the date; longer intervals and fixed dates
 * (pyrotechnics, batteries, HRUs, ship certificates) `longMonths` before it, which leaves time to
 * order or book a survey. Alerts go out on that date and on the day. Every function that takes a
 * `rule` also still accepts the personal `alerts` setting (`AlertSettings`: windows applied as they
 * are), so older callers keep working; ship screens, alerts and reports pass `ShipDueSoon`.
 *
 * Equipment (`lsa_due` rows)
 * - Next due = the hand-set override when present; else interval mode: last done + interval months
 *   (calendar months, clamped to month ends: 31 Jan + 1 month = 28/29 Feb); expiry mode: the fixed date.
 * - Past the date: "expired" for kinds that expire (expiry, HRU expiry, battery expiry), "overdue"
 *   for services and tests. The date itself is "due_soon" (daysLeft 0, reason `due_today`).
 *   "due_soon" from the start of the widest alert window. No usable date: "no_date".
 * - An item's status is its worst due (expired/overdue, then due soon, then no date, then OK; ties go
 *   to the earliest date). A status override (out of service, landed for service) does not change
 *   the computed status: it is reported beside it as a neutral `flag`.
 *
 * Ship certificates: the personal-document rules (`certificateStatus`), without the 6-month rule.
 *
 * Survey windows: for a certificate valid N years, annual windows at the anniversaries of the expiry
 * date (same day and month) in years 1 … N−1, each from 3 months before to 3 months after
 * (clamped to month ends). With 'annual_intermediate' the window `intermediateYear` (2 or 3) is the
 * intermediate one. Per-window overrides replace the anniversary, the edges, or mark it done.
 *
 * Checklists: weekly = 7 days after the last record, monthly = 1 calendar month after it.
 */
import { ValidationError } from './errors'
import { type AlertSettings, type CertificateStatus, certificateStatus } from './expiry'
import { dueKindExpires } from './shipPresets'
import { type StatusKind, activeWindow, normalizeWindows } from './status'
import type {
  ChecklistFrequency,
  ChecklistRecord,
  ChecklistTemplate,
  LsaDue,
  LsaDueKind,
  LsaItem,
  LsaStatusOverride,
  ShipCertificate,
  SurveyWindowOverride,
  Ymd,
} from './types'
import { addDaysYmd, addMonthsYmd, compareYmd, diffDaysYmd, isValidYmd } from './ymd'

export type { AlertSettings } from './expiry'

// ---------------------------------------------------------------------------------------------
// The ship "due soon" rule (lead decision 9)

/** The `shipAlerts.dueSoon` setting: months before the date at which a ship record turns "due soon". */
export interface ShipDueSoon {
  /** Services and tests repeating every `SHORT_INTERVAL_MAX_MONTHS` months or less. Default 1. */
  shortIntervalMonths: number
  /** Longer intervals, fixed expiry dates and ship certificates. Default 3. */
  longMonths: number
}

/** Default rule: 1 month before a short-interval service, 3 months before everything else. */
export const DEFAULT_SHIP_DUE_SOON: Readonly<ShipDueSoon> = { shortIntervalMonths: 1, longMonths: 3 }

/** Intervals up to this many months use the short window. */
export const SHORT_INTERVAL_MAX_MONTHS = 12

/** The choices Settings › Alerts offers (verify against the ship's PMS). */
export const SHIP_SHORT_WINDOW_CHOICES = [1, 2, 3] as const
export const SHIP_LONG_WINDOW_CHOICES = [1, 3, 6] as const

/** What the engine accepts: the ship rule, or the personal `alerts` windows (applied as they are). */
export type DueWindowRule = ShipDueSoon | AlertSettings

export function isShipDueSoon(rule: DueWindowRule): rule is ShipDueSoon {
  return typeof (rule as Partial<ShipDueSoon>).shortIntervalMonths === 'number' && typeof (rule as Partial<ShipDueSoon>).longMonths === 'number'
}

const positiveMonths = (value: number, fallback: number): number => (Number.isInteger(value) && value > 0 ? value : fallback)

/** True when a due uses the short window: interval mode with an interval of 12 months or less. */
export function usesShortWindow(due: Pick<DueInput, 'mode' | 'intervalMonths'>): boolean {
  return due.mode === 'interval' && typeof due.intervalMonths === 'number' && due.intervalMonths > 0 && due.intervalMonths <= SHORT_INTERVAL_MAX_MONTHS
}

/** The "due soon" window (months) of one due under the ship rule. */
export function dueSoonMonths(due: Pick<DueInput, 'mode' | 'intervalMonths'>, rule: ShipDueSoon): number {
  return usesShortWindow(due) ? positiveMonths(rule.shortIntervalMonths, DEFAULT_SHIP_DUE_SOON.shortIntervalMonths) : positiveMonths(rule.longMonths, DEFAULT_SHIP_DUE_SOON.longMonths)
}

/** The alert windows that apply to one due: its one ship window and the day itself, or the personal windows as given. */
export function dueWindows(due: Pick<DueInput, 'mode' | 'intervalMonths'>, rule: DueWindowRule): AlertSettings {
  return isShipDueSoon(rule) ? { monthsBefore: [dueSoonMonths(due, rule)], onDay: true } : rule
}

/** The alert windows of a fixed date (ship certificates): the long window and the day itself. */
export function fixedDateWindows(rule: DueWindowRule): AlertSettings {
  return isShipDueSoon(rule) ? { monthsBefore: [positiveMonths(rule.longMonths, DEFAULT_SHIP_DUE_SOON.longMonths)], onDay: true } : rule
}

// ---------------------------------------------------------------------------------------------
// Equipment dues

export type DueStatusWord = 'expired' | 'overdue' | 'due_soon' | 'ok' | 'no_date'
export const DUE_STATUS_WORDS: readonly DueStatusWord[] = ['expired', 'overdue', 'due_soon', 'no_date', 'ok']

/**
 * Why (stable codes; the UI maps them to `shipregister:dueReason.<code>`).
 * `no_date` nothing to compute from · `invalid_date` a stored date is not a calendar date ·
 * `expired` / `overdue` past the date · `due_today` the date is today · `alert_window` inside a
 * window · `ok` beyond every window.
 */
export type DueReason = 'no_date' | 'invalid_date' | 'expired' | 'overdue' | 'due_today' | 'alert_window' | 'ok'

/** Where the next due date came from. */
export type NextDueSource = 'override' | 'interval' | 'expiry'

/** The fields the engine reads. */
export type DueInput = Pick<LsaDue, 'kind' | 'mode' | 'intervalMonths' | 'lastDoneDate' | 'expiryDate' | 'overrideNextDue'>

export interface NextDue {
  date: Ymd | null
  source: NextDueSource | null
  /** A date was entered but is not a calendar date. */
  invalid: boolean
}

export interface DueStatus {
  status: DueStatusWord
  /** Token for `<StatusChip kind>`: expired/overdue → overdue, due_soon → due, ok → ok, no_date → neutral. */
  kind: StatusKind
  reason: DueReason
  nextDue: Ymd | null
  source: NextDueSource | null
  /** Days from today to the next due date (negative once past); null without a date. */
  daysLeft: number | null
  /** The tightest alert window already entered (months); null outside. */
  windowMonths: number | null
  /** The next alert date on or after today, or null. */
  nextAlertDate: Ymd | null
  /** True when the kind reads "Expired" rather than "Overdue" once past. */
  expires: boolean
}

const blank = (value: string | null | undefined): boolean => value === null || value === undefined || value === ''

/** The next due date of a tracked date (override, interval or fixed expiry). */
export function nextDueDate(due: DueInput): NextDue {
  if (!blank(due.overrideNextDue)) {
    return isValidYmd(due.overrideNextDue) ? { date: due.overrideNextDue, source: 'override', invalid: false } : { date: null, source: null, invalid: true }
  }
  if (due.mode === 'expiry') {
    if (blank(due.expiryDate)) return { date: null, source: null, invalid: false }
    return isValidYmd(due.expiryDate) ? { date: due.expiryDate, source: 'expiry', invalid: false } : { date: null, source: null, invalid: true }
  }
  if (blank(due.lastDoneDate)) return { date: null, source: null, invalid: false }
  if (!isValidYmd(due.lastDoneDate)) return { date: null, source: null, invalid: true }
  const months = due.intervalMonths
  if (months === null || !Number.isInteger(months) || months <= 0) return { date: null, source: null, invalid: false }
  const date = addMonthsYmd(due.lastDoneDate, months)
  return date ? { date, source: 'interval', invalid: false } : { date: null, source: null, invalid: true }
}

/** Status token of a status word. */
export function dueStatusKind(status: DueStatusWord): StatusKind {
  switch (status) {
    case 'expired':
    case 'overdue':
      return 'overdue'
    case 'due_soon':
      return 'due'
    case 'ok':
      return 'ok'
    case 'no_date':
      return 'neutral'
  }
}

/** Sort weight: expired/overdue 0, due soon 1, no date 2, ok 3. */
export function dueStatusRank(status: DueStatusWord): number {
  return status === 'expired' || status === 'overdue' ? 0 : status === 'due_soon' ? 1 : status === 'no_date' ? 2 : 3
}

export interface DueAlertDate {
  date: Ymd
  /** Months before the due date, or null for the alert on the day itself. */
  months: number | null
  dueDate: Ymd
}

/** Alert dates of one due on its next due date: one per window, and the day itself when `onDay`. Oldest first. */
export function dueAlertDates(due: DueInput, rule: DueWindowRule): DueAlertDate[] {
  const next = nextDueDate(due).date
  return next ? alertDatesFor(next, dueWindows(due, rule)) : []
}

/** Alert dates for any due date (shared by equipment and ship certificates). */
export function alertDatesFor(dueDate: Ymd, alerts: AlertSettings): DueAlertDate[] {
  const byDate = new Map<Ymd, DueAlertDate>()
  for (const months of normalizeWindows([...alerts.monthsBefore]).reverse()) {
    const date = addMonthsYmd(dueDate, -months)
    if (date && !byDate.has(date)) byDate.set(date, { date, months, dueDate })
  }
  if (alerts.onDay && !byDate.has(dueDate)) byDate.set(dueDate, { date: dueDate, months: null, dueDate })
  return [...byDate.values()].sort((a, b) => compareYmd(a.date, b.date))
}

export function dueStatus(due: DueInput, today: Ymd, rule: DueWindowRule): DueStatus {
  const alerts = dueWindows(due, rule)
  const expires = dueKindExpires(due.kind)
  const next = nextDueDate(due)
  const base = { expires, windowMonths: null, nextAlertDate: null }
  if (!next.date || !isValidYmd(today)) {
    const reason: DueReason = next.invalid || !isValidYmd(today) ? 'invalid_date' : 'no_date'
    return { ...base, status: 'no_date', kind: 'neutral', reason, nextDue: null, source: null, daysLeft: null }
  }
  const daysLeft = diffDaysYmd(next.date, today) ?? 0
  const nextAlertDate = alertDatesFor(next.date, alerts).find((a) => compareYmd(a.date, today) >= 0)?.date ?? null
  const common = { ...base, nextDue: next.date, source: next.source, daysLeft, nextAlertDate }
  if (daysLeft < 0) {
    const status: DueStatusWord = expires ? 'expired' : 'overdue'
    return { ...common, status, kind: 'overdue', reason: expires ? 'expired' : 'overdue' }
  }
  const windowMonths = activeWindow(next.date, today, alerts.monthsBefore)
  if (daysLeft === 0) return { ...common, status: 'due_soon', kind: 'due', reason: 'due_today', windowMonths }
  if (windowMonths !== null) return { ...common, status: 'due_soon', kind: 'due', reason: 'alert_window', windowMonths }
  return { ...common, status: 'ok', kind: 'ok', reason: 'ok' }
}

export interface DueWithStatus<D extends DueInput = LsaDue> {
  due: D
  status: DueStatus
}

export interface ItemStatus<D extends DueInput = LsaDue> {
  /** The worst due's status word ("no_date" when the item tracks no dates). */
  status: DueStatusWord
  kind: StatusKind
  /** The worst due and its status; null when the item has no dues. */
  worst: DueWithStatus<D> | null
  /** Every due with its status, worst first. */
  dues: DueWithStatus<D>[]
  /** The stored override. */
  override: LsaStatusOverride
  /** Shown as its own neutral flag beside the status; null when in service. */
  flag: Exclude<LsaStatusOverride, 'none'> | null
  nextDue: Ymd | null
  daysLeft: number | null
}

function compareDueStatus(a: DueStatus, b: DueStatus): number {
  const rank = dueStatusRank(a.status) - dueStatusRank(b.status)
  if (rank !== 0) return rank
  if (a.nextDue && b.nextDue) return compareYmd(a.nextDue, b.nextDue)
  return a.nextDue ? -1 : b.nextDue ? 1 : 0
}

/** The item's status: its worst due wins. The override is reported as `flag`, not folded in. */
export function itemStatus<D extends DueInput>(item: Pick<LsaItem, 'statusOverride'>, dues: readonly D[], today: Ymd, rule: DueWindowRule): ItemStatus<D> {
  const evaluated = dues.map((due) => ({ due, status: dueStatus(due, today, rule) })).sort((a, b) => compareDueStatus(a.status, b.status))
  const worst = evaluated[0] ?? null
  const status = worst?.status.status ?? 'no_date'
  const override = item.statusOverride
  return {
    status,
    kind: dueStatusKind(status),
    worst,
    dues: evaluated,
    override,
    flag: override === 'none' ? null : override,
    nextDue: worst?.status.nextDue ?? null,
    daysLeft: worst?.status.daysLeft ?? null,
  }
}

export interface MarkDoneOptions {
  /** Expiry mode: the new expiry date (e.g. of the replacement flares or battery). Required there. */
  newExpiryDate?: Ymd | null
  /** When given, a `date` after it is refused (no future "done"). */
  today?: Ymd
}

export interface MarkDoneResult {
  /** What to store on the due: last done (interval mode) or the new expiry (expiry mode); the override is cleared. */
  patch: { lastDoneDate?: Ymd; expiryDate?: Ymd; overrideNextDue: null }
  /** The service-log entry to keep. */
  log: { kind: LsaDueKind; doneDate: Ymd; dueDateBefore: Ymd | null; nextDueAfter: Ymd | null }
}

/**
 * "Mark done" on `date`. Interval mode moves last-done to `date` (the next due follows from the
 * interval); expiry mode needs the new expiry date. Either way a hand-set next-due override is
 * cleared. Throws `ValidationError` for an invalid or future date, or a missing/backwards new expiry.
 */
export function markDone(due: DueInput, date: Ymd, options: MarkDoneOptions = {}): MarkDoneResult {
  const issues: string[] = []
  if (!isValidYmd(date)) issues.push('date: expected a calendar date')
  else if (options.today && isValidYmd(options.today) && compareYmd(date, options.today) > 0) issues.push('date: cannot be after today')
  if (due.mode === 'expiry') {
    if (!isValidYmd(options.newExpiryDate)) issues.push('newExpiryDate: required for a fixed-date item')
    else if (isValidYmd(date) && compareYmd(options.newExpiryDate, date) <= 0) issues.push('newExpiryDate: must be after the date done')
  }
  if (issues.length) throw new ValidationError('Invalid "mark done"', issues)
  const before = nextDueDate(due).date
  if (due.mode === 'expiry') {
    const expiryDate = options.newExpiryDate as Ymd
    return { patch: { expiryDate, overrideNextDue: null }, log: { kind: due.kind, doneDate: date, dueDateBefore: before, nextDueAfter: expiryDate } }
  }
  const after = nextDueDate({ ...due, lastDoneDate: date, overrideNextDue: null }).date
  return { patch: { lastDoneDate: date, overrideNextDue: null }, log: { kind: due.kind, doneDate: date, dueDateBefore: before, nextDueAfter: after } }
}

// ---------------------------------------------------------------------------------------------
// Ship certificates

export type ShipCertificateStatusInput = Pick<ShipCertificate, 'expiryDate' | 'noExpiry'>

/**
 * Expiry status of a ship certificate: valid / expiring_soon / expired / no_expiry, with the
 * personal-document rules (expired from the day after; the day itself is expiring soon; windows
 * from the ship rule's long window, or the personal windows when given). The 6-month passport rule
 * never applies.
 */
export function shipCertificateStatus(cert: ShipCertificateStatusInput, today: Ymd, rule: DueWindowRule): CertificateStatus {
  return certificateStatus(
    { typeKey: null, customType: null, category: 'other', expiryDate: cert.expiryDate, noExpiry: cert.noExpiry, revalidationDate: null, supersededById: null },
    today,
    fixedDateWindows(rule),
  )
}

/** Expiry alert dates of a ship certificate (none for "No expiry" or no date). */
export function shipCertificateAlertDates(cert: ShipCertificateStatusInput, rule: DueWindowRule): DueAlertDate[] {
  if (cert.noExpiry || !isValidYmd(cert.expiryDate)) return []
  return alertDatesFor(cert.expiryDate, fixedDateWindows(rule))
}

// ---------------------------------------------------------------------------------------------
// Survey windows

export type SurveyWindowStatus = 'upcoming' | 'open' | 'missed' | 'done'

export interface SurveyWindow {
  /** 1 = first anniversary. */
  index: number
  anniversary: Ymd
  opens: Ymd
  closes: Ymd
  intermediate: boolean
  status: SurveyWindowStatus
  doneDate: Ymd | null
  /** Days from today to the opening (negative once open or past). */
  daysToOpen: number
  /** Days from today to the closing (negative once past). */
  daysToClose: number
  /** Any part of this window comes from an override. */
  overridden: boolean
}

/** ±3 months around the anniversary (calendar months, clamped to month ends). */
export const SURVEY_WINDOW_MONTHS = 3
/** Used when the issue date is missing or unreadable. */
export const DEFAULT_VALIDITY_YEARS = 5

export type SurveyWindowInput = Pick<ShipCertificate, 'issueDate' | 'expiryDate' | 'noExpiry' | 'surveyMode' | 'intermediateYear' | 'windowOverrides'>

/**
 * Whole years of validity: issue → expiry rounded to the nearest year (a certificate issued
 * 15 Jun 2024 and expiring 14 Jun 2029 is 5 years). Without a usable issue date: 5. Null without
 * an expiry date. Clamped to 1–10.
 */
export function validityYears(cert: Pick<ShipCertificate, 'issueDate' | 'expiryDate' | 'noExpiry'>): number | null {
  if (cert.noExpiry || !isValidYmd(cert.expiryDate)) return null
  if (!isValidYmd(cert.issueDate)) return DEFAULT_VALIDITY_YEARS
  const days = diffDaysYmd(cert.expiryDate, cert.issueDate)
  if (days === null || days <= 0) return DEFAULT_VALIDITY_YEARS
  return Math.min(10, Math.max(1, Math.round(days / 365.25)))
}

function windowStatus(today: Ymd, opens: Ymd, closes: Ymd, doneDate: Ymd | null): SurveyWindowStatus {
  if (doneDate) return 'done'
  if (compareYmd(today, opens) < 0) return 'upcoming'
  if (compareYmd(today, closes) <= 0) return 'open'
  return 'missed'
}

function cleanOverride(raw: SurveyWindowOverride | undefined): SurveyWindowOverride {
  if (!raw || typeof raw !== 'object') return {}
  const out: SurveyWindowOverride = {}
  if (isValidYmd(raw.anniversary)) out.anniversary = raw.anniversary
  if (isValidYmd(raw.opens)) out.opens = raw.opens
  if (isValidYmd(raw.closes)) out.closes = raw.closes
  if (isValidYmd(raw.doneDate)) out.doneDate = raw.doneDate
  return out
}

/**
 * Annual survey windows of a certificate, oldest first. Empty for 'none', "No expiry", or no
 * expiry date. Windows at years 1 … N−1 of an N-year certificate; `today` sets each status.
 */
export function surveyWindows(cert: SurveyWindowInput, today: Ymd): SurveyWindow[] {
  if (cert.surveyMode === 'none') return []
  const years = validityYears(cert)
  if (years === null || years < 2 || !isValidYmd(cert.expiryDate) || !isValidYmd(today)) return []
  const expiry = cert.expiryDate
  const out: SurveyWindow[] = []
  for (let index = 1; index < years; index += 1) {
    const override = cleanOverride(cert.windowOverrides?.[String(index)])
    const computed = addMonthsYmd(expiry, -12 * (years - index))
    if (!computed) continue
    const anniversary = override.anniversary ?? computed
    const opens = override.opens ?? addMonthsYmd(anniversary, -SURVEY_WINDOW_MONTHS) ?? anniversary
    const closes = override.closes ?? addMonthsYmd(anniversary, SURVEY_WINDOW_MONTHS) ?? anniversary
    const doneDate = override.doneDate ?? null
    out.push({
      index,
      anniversary,
      opens,
      closes,
      intermediate: cert.surveyMode === 'annual_intermediate' && cert.intermediateYear === index,
      status: windowStatus(today, opens, closes, doneDate),
      doneDate,
      daysToOpen: diffDaysYmd(opens, today) ?? 0,
      daysToClose: diffDaysYmd(closes, today) ?? 0,
      overridden: Object.keys(override).length > 0,
    })
  }
  return out
}

/** Survey windows that need attention: open ones, the next upcoming one, and the latest missed one (if nothing later was done). */
export function attentionWindows(windows: readonly SurveyWindow[]): SurveyWindow[] {
  const out: SurveyWindow[] = windows.filter((w) => w.status === 'open')
  const upcoming = windows.find((w) => w.status === 'upcoming')
  if (upcoming) out.push(upcoming)
  const lastDoneIndex = Math.max(0, ...windows.filter((w) => w.status === 'done').map((w) => w.index))
  const missed = windows.filter((w) => w.status === 'missed' && w.index > lastDoneIndex).pop()
  if (missed) out.push(missed)
  return out.sort((a, b) => a.index - b.index)
}

/** Opening dates still to come (for "window opens today" alerts), with the window. */
export function surveyOpeningDates(cert: SurveyWindowInput, today: Ymd): SurveyWindow[] {
  return surveyWindows(cert, today).filter((w) => w.status === 'upcoming' || (w.status === 'open' && w.daysToOpen === 0))
}

// ---------------------------------------------------------------------------------------------
// Checklists

export type ChecklistDueStatus = 'never_done' | 'overdue' | 'due_soon' | 'ok'

/** Days before the next due date at which a checklist reads "due soon" (the date itself included). */
export const CHECKLIST_DUE_SOON_DAYS: Record<ChecklistFrequency, number> = { weekly: 1, monthly: 3 }

export interface ChecklistDue {
  status: ChecklistDueStatus
  kind: StatusKind
  /** Today for a checklist never done. */
  nextDue: Ymd
  daysLeft: number
  lastDate: Ymd | null
}

/** The next date after `last`: weekly + 7 days, monthly + 1 calendar month (31 Jan → 28/29 Feb). */
export function nextChecklistDate(frequency: ChecklistFrequency, last: Ymd): Ymd | null {
  return frequency === 'weekly' ? addDaysYmd(last, 7) : addMonthsYmd(last, 1)
}

/**
 * When a checklist is next due, from its latest record. Never done → due today ('never_done',
 * kind due). Past the date → 'overdue'; within `CHECKLIST_DUE_SOON_DAYS` (the date included) → 'due_soon'.
 */
export function checklistDue(
  template: Pick<ChecklistTemplate, 'frequency'>,
  lastRecord: Pick<ChecklistRecord, 'performedDate'> | null | undefined,
  today: Ymd,
): ChecklistDue {
  const last = lastRecord && isValidYmd(lastRecord.performedDate) ? lastRecord.performedDate : null
  const next = last ? nextChecklistDate(template.frequency, last) : null
  if (!next || !isValidYmd(today)) return { status: 'never_done', kind: 'due', nextDue: today, daysLeft: 0, lastDate: last }
  const daysLeft = diffDaysYmd(next, today) ?? 0
  if (daysLeft < 0) return { status: 'overdue', kind: 'overdue', nextDue: next, daysLeft, lastDate: last }
  if (daysLeft <= CHECKLIST_DUE_SOON_DAYS[template.frequency]) return { status: 'due_soon', kind: 'due', nextDue: next, daysLeft, lastDate: last }
  return { status: 'ok', kind: 'ok', nextDue: next, daysLeft, lastDate: last }
}

// ---------------------------------------------------------------------------------------------
// Across the register

export type ExpiringSource = 'equipment' | 'certificate' | 'survey' | 'checklist'

export interface ExpiringEntry {
  /** Unique within one result: `<source>:<id>[:<due id or window index>]`. */
  key: string
  source: ExpiringSource
  /** The item, certificate or template id (the record the UI opens). */
  refId: string
  /** The date that falls due (next due, expiry, window opening/closing, checklist due). */
  date: Ymd
  daysLeft: number
  /** Status word of the source (`DueStatusWord`, certificate status, `SurveyWindowStatus`, `ChecklistDueStatus`). */
  status: string
  kind: StatusKind
  item?: LsaItem
  due?: LsaDue
  /** Out-of-service / landed flag of the item, if any. */
  flag?: Exclude<LsaStatusOverride, 'none'> | null
  certificate?: ShipCertificate
  window?: SurveyWindow
  template?: ChecklistTemplate
}

export interface ExpiringInput {
  items: ReadonlyArray<{ item: LsaItem; dues: readonly LsaDue[] }>
  certificates: readonly ShipCertificate[]
  checklists: ReadonlyArray<{ template: ChecklistTemplate; lastRecord: Pick<ChecklistRecord, 'performedDate'> | null }>
}

export interface ExpiringOptions {
  /** Include what is already overdue or expired (default true). */
  includeOverdue?: boolean
  /** Include items flagged out of service or landed (default true; the dashboard leaves them out). */
  includeFlagged?: boolean
  /** Which sources (default all four). */
  sources?: readonly ExpiringSource[]
}

/**
 * Everything falling due within `days` of today (today + days included), across equipment dues,
 * ship certificates, survey windows (opening dates of upcoming windows, closing dates of open
 * ones, and the latest missed one) and checklists. Overdue entries are included unless
 * `includeOverdue: false`. Sorted by date, then source.
 */
export function expiringWithin(input: ExpiringInput, today: Ymd, days: number, rule: DueWindowRule, options: ExpiringOptions = {}): ExpiringEntry[] {
  if (!isValidYmd(today) || !Number.isFinite(days) || days < 0) return []
  const until = addDaysYmd(today, Math.trunc(days))
  if (!until) return []
  const includeOverdue = options.includeOverdue ?? true
  const includeFlagged = options.includeFlagged ?? true
  const sources = new Set<ExpiringSource>(options.sources ?? ['equipment', 'certificate', 'survey', 'checklist'])
  const out: ExpiringEntry[] = []
  const inRange = (date: Ymd, daysLeft: number): boolean => compareYmd(date, until) <= 0 && (includeOverdue || daysLeft >= 0)

  if (sources.has('equipment')) {
    for (const { item, dues } of input.items) {
      const flag = item.statusOverride === 'none' ? null : item.statusOverride
      if (flag && !includeFlagged) continue
      for (const due of dues) {
        const s = dueStatus(due, today, rule)
        if (!s.nextDue || s.daysLeft === null || !inRange(s.nextDue, s.daysLeft)) continue
        out.push({ key: `equipment:${item.id}:${due.id}`, source: 'equipment', refId: item.id, date: s.nextDue, daysLeft: s.daysLeft, status: s.status, kind: s.kind, item, due, flag })
      }
    }
  }
  if (sources.has('certificate')) {
    for (const certificate of input.certificates) {
      const s = shipCertificateStatus(certificate, today, rule)
      if (!s.dueDate || s.daysLeft === null || !inRange(s.dueDate, s.daysLeft)) continue
      out.push({ key: `certificate:${certificate.id}`, source: 'certificate', refId: certificate.id, date: s.dueDate, daysLeft: s.daysLeft, status: s.status, kind: s.kind, certificate })
    }
  }
  if (sources.has('survey')) {
    for (const certificate of input.certificates) {
      for (const window of attentionWindows(surveyWindows(certificate, today))) {
        const date = window.status === 'upcoming' ? window.opens : window.closes
        const daysLeft = window.status === 'upcoming' ? window.daysToOpen : window.daysToClose
        if (!inRange(date, daysLeft)) continue
        const kind: StatusKind = window.status === 'missed' ? 'overdue' : window.status === 'open' ? 'due' : 'ok'
        out.push({ key: `survey:${certificate.id}:${window.index}`, source: 'survey', refId: certificate.id, date, daysLeft, status: window.status, kind, certificate, window })
      }
    }
  }
  if (sources.has('checklist')) {
    for (const { template, lastRecord } of input.checklists) {
      const s = checklistDue(template, lastRecord, today)
      if (!inRange(s.nextDue, s.daysLeft)) continue
      out.push({ key: `checklist:${template.id}`, source: 'checklist', refId: template.id, date: s.nextDue, daysLeft: s.daysLeft, status: s.status, kind: s.kind, template })
    }
  }
  const order: ExpiringSource[] = ['equipment', 'certificate', 'survey', 'checklist']
  return out.sort(
    (a, b) =>
      compareYmd(a.date, b.date) ||
      order.indexOf(a.source) - order.indexOf(b.source) ||
      (a.template?.position ?? 0) - (b.template?.position ?? 0) ||
      a.key.localeCompare(b.key),
  )
}

// ---------------------------------------------------------------------------------------------
// Counts

export interface TypeTotal {
  /** Preset key, or null for a custom type. */
  typeKey: string | null
  customType: string | null
  category: LsaItem['category']
  total: number
  /** Distinct locations, in first-seen order. */
  locations: string[]
  items: number
}

/**
 * Quantities totalled by type across locations (lifejackets: 24 on the bridge deck + 6 in the
 * engine room = 30). Custom types group by their label, case and spacing ignored. Order: first seen.
 */
export function quantityByType(items: ReadonlyArray<Pick<LsaItem, 'typeKey' | 'customType' | 'category' | 'quantity' | 'location'>>): TypeTotal[] {
  const groups = new Map<string, TypeTotal>()
  for (const item of items) {
    const key = item.typeKey ? `preset:${item.typeKey}` : `custom:${item.category}:${(item.customType ?? '').trim().replace(/\s+/g, ' ').toLowerCase()}`
    let group = groups.get(key)
    if (!group) {
      group = { typeKey: item.typeKey, customType: item.typeKey ? null : (item.customType?.trim() ?? null), category: item.category, total: 0, locations: [], items: 0 }
      groups.set(key, group)
    }
    group.total += Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0
    group.items += 1
    const location = item.location.trim()
    if (location && !group.locations.includes(location)) group.locations.push(location)
  }
  return [...groups.values()]
}
