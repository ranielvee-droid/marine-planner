/**
 * Pure helpers for the certificate register: status per record, search, filters, sorting,
 * grouping, counts, number masking and the status explanation. No React, no database.
 */
import { certificateTypeLabel, getCertificatePreset } from '@/domain/certificatePresets'
import { type AlertSettings, type CertificateStatus, certificateStatus } from '@/domain/expiry'
import { CERTIFICATE_CATEGORIES, type Certificate, type CertificateCategory, type Ymd } from '@/domain/types'
import type { StatusKind } from '@/design/components'
import { maskSensitive } from '@/lib/format'

/** One register row: the record, its computed status and its translated type label. */
export interface RegisterEntry {
  cert: Certificate
  status: CertificateStatus
  label: string
}

/** Status filter buckets. `no_date` = an expiry is expected but none is entered. */
export const STATUS_FILTERS = ['expired', 'expiring_soon', 'valid', 'no_expiry', 'no_date', 'in_renewal', 'submitted_to_agency'] as const
export type StatusFilter = (typeof STATUS_FILTERS)[number]

export type CategoryFilter = 'all' | CertificateCategory
export type SortMode = 'urgent' | 'expiry'

export interface RegisterFilters {
  query: string
  statuses: StatusFilter[]
  category: CategoryFilter
  sort: SortMode
}

export const DEFAULT_FILTERS: RegisterFilters = { query: '', statuses: [], category: 'all', sort: 'urgent' }

type T = (key: string, options?: Record<string, unknown>) => string

export function toEntry(cert: Certificate, today: Ymd, alerts: AlertSettings, t: (key: string) => string): RegisterEntry {
  return { cert, status: certificateStatus(cert, today, alerts), label: certificateTypeLabel(cert, t) }
}

/**
 * The type's preset label ("Passport"), or "Custom document" for the officer's own type: for anything that
 * leaves the app (shared file names), where the officer's own wording must not travel.
 */
export function presetTypeLabel(cert: Pick<Certificate, 'typeKey' | 'customType'>, t: (key: string) => string): string {
  const preset = getCertificatePreset(cert.typeKey)
  if (preset) return t(preset.labelKey)
  return t('certificates:types.custom')
}

/** The health bucket of a record (a missing or unreadable date is its own bucket, never "valid"). */
export function healthBucket(status: CertificateStatus): Exclude<StatusFilter, 'in_renewal' | 'submitted_to_agency'> {
  if (status.reason === 'missing_date' || status.reason === 'invalid_date') return 'no_date'
  return status.status
}

export function matchesStatus(entry: RegisterEntry, statuses: readonly StatusFilter[]): boolean {
  if (statuses.length === 0) return true
  const bucket = healthBucket(entry.status)
  return statuses.some((s) => (s === 'in_renewal' || s === 'submitted_to_agency' ? entry.cert.workflow === s : bucket === s))
}

function fold(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

/** Every word of the query must appear in the type, title, number, authority or notes. */
export function matchesQuery(entry: RegisterEntry, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const c = entry.cert
  const haystack = fold([entry.label, c.customType, c.title, c.number, c.issuingAuthority, c.placeOfIssue, c.trainingCentre, c.grade, c.notes].filter(Boolean).join(' \u0001 '))
  return words.every((w) => haystack.includes(w))
}

export function matchesCategory(entry: RegisterEntry, category: CategoryFilter): boolean {
  return category === 'all' || entry.cert.category === category
}

const URGENCY: Record<ReturnType<typeof healthBucket>, number> = { expired: 0, expiring_soon: 1, no_date: 2, valid: 3, no_expiry: 4 }

function byLabel(a: RegisterEntry, b: RegisterEntry): number {
  return a.label.localeCompare(b.label)
}

/** Most urgent first: expired, expiring soon, missing date, valid, no expiry; then fewest days left. */
export function compareUrgent(a: RegisterEntry, b: RegisterEntry): number {
  const rank = URGENCY[healthBucket(a.status)] - URGENCY[healthBucket(b.status)]
  if (rank !== 0) return rank
  const da = a.status.daysLeft ?? Number.POSITIVE_INFINITY
  const db = b.status.daysLeft ?? Number.POSITIVE_INFINITY
  if (da !== db) return da < db ? -1 : 1
  return byLabel(a, b)
}

/** Soonest expiry date first; "No expiry" and undated last. */
export function compareExpiry(a: RegisterEntry, b: RegisterEntry): number {
  const ea = a.cert.noExpiry ? null : a.cert.expiryDate
  const eb = b.cert.noExpiry ? null : b.cert.expiryDate
  if (ea && eb && ea !== eb) return ea < eb ? -1 : 1
  if (ea && !eb) return -1
  if (!ea && eb) return 1
  return byLabel(a, b)
}

export function sortEntries(entries: readonly RegisterEntry[], sort: SortMode): RegisterEntry[] {
  return [...entries].sort(sort === 'expiry' ? compareExpiry : compareUrgent)
}

/** Search + category + status filters, sorted. */
export function applyFilters(entries: readonly RegisterEntry[], filters: RegisterFilters): RegisterEntry[] {
  return sortEntries(
    entries.filter((e) => matchesQuery(e, filters.query) && matchesCategory(e, filters.category) && matchesStatus(e, filters.statuses)),
    filters.sort,
  )
}

export interface RegisterGroup {
  category: CertificateCategory
  entries: RegisterEntry[]
}

/** Groups in the fixed category order, empty groups left out; order inside a group is kept. */
export function groupByCategory(entries: readonly RegisterEntry[]): RegisterGroup[] {
  return CERTIFICATE_CATEGORIES.map((category) => ({ category, entries: entries.filter((e) => e.cert.category === category) })).filter((g) => g.entries.length > 0)
}

/** True when a record belongs in "Needs attention": expired, expiring soon, no date, or failing the next-contract check. */
export function needsAttention(entry: RegisterEntry, failingIds: ReadonlySet<string>): boolean {
  const bucket = healthBucket(entry.status)
  return bucket === 'expired' || bucket === 'expiring_soon' || bucket === 'no_date' || failingIds.has(entry.cert.id)
}

/** A section of the register list: "Needs attention", a category, or the whole flat list ("Expiry date" order). */
export type ListSectionKey = 'attention' | 'all' | CertificateCategory

export interface ListSection {
  key: ListSectionKey
  entries: RegisterEntry[]
}

/**
 * The register's sections for the order chosen. Most urgent: "Needs attention" first (expired, expiring
 * soon, no date, failing the next-contract check), then the category groups with the rest. Expiry date:
 * one flat list by date. `entries` must already be filtered and sorted.
 */
export function listSections(entries: readonly RegisterEntry[], sort: SortMode, failingIds: ReadonlySet<string> = new Set()): ListSection[] {
  if (entries.length === 0) return []
  if (sort === 'expiry') return [{ key: 'all', entries: [...entries] }]
  const attention = entries.filter((e) => needsAttention(e, failingIds))
  const rest = entries.filter((e) => !needsAttention(e, failingIds))
  const sections: ListSection[] = attention.length > 0 ? [{ key: 'attention', entries: attention }] : []
  for (const group of groupByCategory(rest)) sections.push({ key: group.category, entries: group.entries })
  return sections
}

/** Status pills shown in the list's one scrolling row (health only; the workflow flags live in the Filter sheet). */
export const HEALTH_FILTERS = ['expired', 'expiring_soon', 'valid', 'no_expiry', 'no_date'] as const satisfies readonly StatusFilter[]
/** The renewal-progress options of the Filter sheet. */
export const WORKFLOW_FILTERS = ['in_renewal', 'submitted_to_agency'] as const satisfies readonly StatusFilter[]

/** How many choices inside the Filter sheet differ from the default (the count on the Filter pill). */
export function sheetFilterCount(filters: RegisterFilters): number {
  return (filters.category !== 'all' ? 1 : 0) + (filters.sort !== 'urgent' ? 1 : 0) + filters.statuses.filter((s) => (WORKFLOW_FILTERS as readonly string[]).includes(s)).length
}

/** Counts per status pill, over the records the search and category already let through. */
export function statusCounts(entries: readonly RegisterEntry[], filters: Pick<RegisterFilters, 'query' | 'category'>): Record<StatusFilter, number> {
  const counts = Object.fromEntries(STATUS_FILTERS.map((s) => [s, 0])) as Record<StatusFilter, number>
  for (const e of entries) {
    if (!matchesQuery(e, filters.query) || !matchesCategory(e, filters.category)) continue
    counts[healthBucket(e.status)] += 1
    if (e.cert.workflow === 'in_renewal' || e.cert.workflow === 'submitted_to_agency') counts[e.cert.workflow] += 1
  }
  return counts
}

/** Counts per category pill, over the records the search and status filters let through. */
export function categoryCounts(entries: readonly RegisterEntry[], filters: Pick<RegisterFilters, 'query' | 'statuses'>): Record<CategoryFilter, number> {
  const counts = Object.fromEntries((['all', ...CERTIFICATE_CATEGORIES] as const).map((c) => [c, 0])) as Record<CategoryFilter, number>
  for (const e of entries) {
    if (!matchesQuery(e, filters.query) || !matchesStatus(e, filters.statuses)) continue
    counts.all += 1
    counts[e.cert.category] += 1
  }
  return counts
}

export function hasActiveFilters(filters: RegisterFilters): boolean {
  return filters.query.trim() !== '' || filters.statuses.length > 0 || filters.category !== 'all'
}

/** Totals for the summary card: expired, expiring soon, and everything else that is fine. */
export function healthTotals(entries: readonly RegisterEntry[]): { expired: number; expiring: number; valid: number; noDate: number } {
  const totals = { expired: 0, expiring: 0, valid: 0, noDate: 0 }
  for (const e of entries) {
    const b = healthBucket(e.status)
    if (b === 'expired') totals.expired += 1
    else if (b === 'expiring_soon') totals.expiring += 1
    else if (b === 'no_date') totals.noDate += 1
    else totals.valid += 1
  }
  return totals
}

// ---------------------------------------------------------------------------------------------
// URL <-> filters (the register's filters live in the query string, so Back and screenshots keep them)

const CATEGORY_SET: ReadonlySet<string> = new Set(CERTIFICATE_CATEGORIES)
const STATUS_SET: ReadonlySet<string> = new Set(STATUS_FILTERS)

export function filtersFromSearch(params: URLSearchParams): RegisterFilters {
  const category = params.get('category') ?? 'all'
  const statuses = (params.get('status') ?? '')
    .split(',')
    .filter((s): s is StatusFilter => STATUS_SET.has(s))
  return {
    query: params.get('q') ?? '',
    statuses: [...new Set(statuses)],
    category: CATEGORY_SET.has(category) ? (category as CertificateCategory) : 'all',
    sort: params.get('sort') === 'expiry' ? 'expiry' : 'urgent',
  }
}

/** Writes the filters into a copy of `params`, leaving other parameters (e.g. `seed`) alone. */
export function filtersToSearch(filters: RegisterFilters, params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params)
  const set = (key: string, value: string | null): void => {
    if (value) next.set(key, value)
    else next.delete(key)
  }
  set('q', filters.query.trim() ? filters.query : null)
  set('status', filters.statuses.length ? filters.statuses.join(',') : null)
  set('category', filters.category === 'all' ? null : filters.category)
  set('sort', filters.sort === 'expiry' ? 'expiry' : null)
  return next
}

// ---------------------------------------------------------------------------------------------
// Display

/** `•••• 000A`: the number masked to its last 4 characters. */
export function maskNumber(number: string): string {
  return maskSensitive(number, 4)
}

/** The chip word and kind for a status (always icon + word; a missing date reads "No date"). */
export function statusChip(status: CertificateStatus, t: T): { kind: StatusKind; label: string } {
  if (status.reason === 'missing_date' || status.reason === 'invalid_date') return { kind: 'neutral', label: t('certificates:statusWord.missing') }
  return { kind: status.kind, label: t(`certificates:status.${status.status}`) }
}

/**
 * One or two sentences that explain the status: "Expires in 42 days, within your 3-month alert."
 * or "Passport: under 6 months' validity. …". `formatDate` turns a Ymd into "12 Aug 2027".
 */
export function explainStatus(entry: RegisterEntry, t: T, formatDate: (ymd: Ymd) => string): string {
  const s = entry.status
  if (s.superseded) return t('certificates:explain.superseded')
  const reval = s.dueKind === 'revalidation'
  const next = s.nextAlertDate && s.nextAlertDate !== s.dueDate ? ` ${t('certificates:explain.nextAlert', { date: formatDate(s.nextAlertDate) })}` : ''
  switch (s.reason) {
    case 'no_expiry':
      return t('certificates:explain.noExpiry')
    case 'missing_date':
      return t('certificates:explain.missingDate')
    case 'invalid_date':
      return t('certificates:explain.invalidDate')
    case 'expired': {
      const count = Math.abs(s.daysLeft ?? 0)
      return t(reval ? 'certificates:explain.expiredRevalidation' : 'certificates:explain.expired', { count, date: s.dueDate ? formatDate(s.dueDate) : '' })
    }
    case 'due_today':
      return t(reval ? 'certificates:explain.dueTodayRevalidation' : 'certificates:explain.dueToday')
    case 'alert_window':
      return t(reval ? 'certificates:explain.windowRevalidation' : 'certificates:explain.window', { count: s.daysLeft ?? 0, months: s.windowMonths ?? 0 }) + next
    case 'six_month_rule':
      return t('certificates:explain.sixMonth', { label: entry.label }) + next
    case 'valid':
      return t(reval ? 'certificates:explain.validRevalidation' : 'certificates:explain.valid', { count: s.daysLeft ?? 0 }) + next
  }
}

/** "340 KB" / "1.2 MB" for a scan's size. */
export function formatSize(bytes: number | null, t: T): string {
  if (bytes === null || !Number.isFinite(bytes)) return ''
  if (bytes < 1024 * 1024) return t('certificates:scans.kb', { value: Math.max(1, Math.round(bytes / 1024)) })
  return t('certificates:scans.mb', { value: (bytes / (1024 * 1024)).toFixed(1) })
}
