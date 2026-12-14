/**
 * The LSA/FFA register list (pure): entries with their computed status, the filters (status pills,
 * then category, location and type in the Filter sheet), and the sections: "Needs attention" first,
 * then Life-saving appliances and Fire-fighting appliances, each grouped by location.
 */
import type { LsaItemWithDues } from '@/data/repositories'
import { getLsaPreset } from '@/domain/shipPresets'
import { type DueWindowRule, type ItemStatus, dueStatusRank, itemStatus, quantityByType } from '@/domain/shipDue'
import type { LsaCategory, LsaDue, LsaItem, Ymd } from '@/domain/types'
import { compareYmd } from '@/domain/ymd'

import { itemTypeLabel, type Translate } from '../register/labels'

export interface EquipmentEntry {
  item: LsaItem
  dues: LsaDue[]
  status: ItemStatus<LsaDue>
  /** "Liferaft", or the custom type. */
  label: string
  /** Filter key of the type: the preset key, or `custom:<label>`. */
  typeKey: string
  /** A type counted by location (lifejackets, immersion suits): the quantity is shown. */
  counted: boolean
  /** Counted types kept at several locations: the total on board and how many locations. */
  typeTotal: { total: number; locations: number } | null
}

export const STATUS_FILTERS = ['overdue', 'due_soon', 'ok', 'no_date', 'flagged'] as const
export type StatusFilter = (typeof STATUS_FILTERS)[number]
export type CategoryFilter = 'all' | LsaCategory

export interface EquipmentFilters {
  statuses: StatusFilter[]
  category: CategoryFilter
  locations: string[]
  types: string[]
  query: string
}

export const DEFAULT_FILTERS: EquipmentFilters = { statuses: [], category: 'all', locations: [], types: [], query: '' }

const naturalCompare = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })

export function typeFilterKey(item: Pick<LsaItem, 'typeKey' | 'customType'>): string {
  return item.typeKey ?? `custom:${(item.customType ?? '').trim().replace(/\s+/g, ' ').toLowerCase()}`
}

/** Entries with their status, worst due first inside each item. */
export function toEntries(items: readonly LsaItemWithDues[], today: Ymd, rule: DueWindowRule, t: Translate): EquipmentEntry[] {
  const totals = new Map<string, { total: number; locations: number }>()
  for (const group of quantityByType(items.map((x) => x.item))) {
    const counted = group.typeKey ? Boolean(getLsaPreset(group.typeKey)?.countByLocation) : false
    if (counted && group.items > 1) totals.set(group.typeKey ?? '', { total: group.total, locations: Math.max(group.locations.length, group.items) })
  }
  return items.map(({ item, dues }) => ({
    item,
    dues,
    status: itemStatus(item, dues, today, rule),
    label: itemTypeLabel(item, t),
    typeKey: typeFilterKey(item),
    counted: Boolean(getLsaPreset(item.typeKey)?.countByLocation),
    typeTotal: item.typeKey ? (totals.get(item.typeKey) ?? null) : null,
  }))
}

/** Which pill an entry counts under (expired is counted with overdue). */
export function statusBucket(entry: Pick<EquipmentEntry, 'status'>): Exclude<StatusFilter, 'flagged'> {
  const s = entry.status.status
  return s === 'expired' || s === 'overdue' ? 'overdue' : s
}

export function matchesStatus(entry: EquipmentEntry, filter: StatusFilter): boolean {
  return filter === 'flagged' ? entry.status.flag !== null : statusBucket(entry) === filter
}

/** Needs attention: past due or due soon, and in service. */
export function needsAttention(entry: EquipmentEntry): boolean {
  const bucket = statusBucket(entry)
  return entry.status.flag === null && (bucket === 'overdue' || bucket === 'due_soon')
}

function matchesQuery(entry: EquipmentEntry, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const serial = (entry.item.serialNumber ?? '').toLowerCase()
  const compact = (s: string): string => s.replace(/[\s\-./]/g, '')
  return (
    entry.label.toLowerCase().includes(q) ||
    entry.item.location.toLowerCase().includes(q) ||
    (entry.item.makeModel ?? '').toLowerCase().includes(q) ||
    (serial !== '' && compact(serial).includes(compact(q)))
  )
}

/** Everything but the status pills (the pills show counts within these). */
function matchesOther(entry: EquipmentEntry, filters: EquipmentFilters): boolean {
  if (filters.category !== 'all' && entry.item.category !== filters.category) return false
  if (filters.locations.length > 0 && !filters.locations.includes(entry.item.location.trim())) return false
  if (filters.types.length > 0 && !filters.types.includes(entry.typeKey)) return false
  return matchesQuery(entry, filters.query)
}

export function applyFilters(entries: readonly EquipmentEntry[], filters: EquipmentFilters): EquipmentEntry[] {
  return entries.filter((e) => matchesOther(e, filters) && (filters.statuses.length === 0 || filters.statuses.some((s) => matchesStatus(e, s))))
}

export function statusCounts(entries: readonly EquipmentEntry[], filters: EquipmentFilters): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = { overdue: 0, due_soon: 0, ok: 0, no_date: 0, flagged: 0 }
  for (const e of entries) {
    if (!matchesOther(e, filters)) continue
    counts[statusBucket(e)] += 1
    if (e.status.flag) counts.flagged += 1
  }
  return counts
}

/** Number of choices made in the Filter sheet (category, locations, types). */
export function sheetFilterCount(filters: EquipmentFilters): number {
  return (filters.category === 'all' ? 0 : 1) + filters.locations.length + filters.types.length
}

/** Worst first, then the soonest date, then the name. */
export function compareEntries(a: EquipmentEntry, b: EquipmentEntry): number {
  const rank = dueStatusRank(a.status.status) - dueStatusRank(b.status.status)
  if (rank !== 0) return rank
  if (a.status.nextDue && b.status.nextDue) {
    const byDate = compareYmd(a.status.nextDue, b.status.nextDue)
    if (byDate !== 0) return byDate
  } else if (a.status.nextDue || b.status.nextDue) return a.status.nextDue ? -1 : 1
  return naturalCompare(a.label, b.label) || naturalCompare(a.item.location, b.item.location)
}

export interface LocationGroup {
  /** '' for items without a location. */
  location: string
  entries: EquipmentEntry[]
}

export interface EquipmentSection {
  key: 'attention' | LsaCategory
  entries: EquipmentEntry[]
  /** By location (categories only); "Needs attention" is one flat group. */
  groups: LocationGroup[]
}

/** "Needs attention" first (flat, worst first), then LSA and FFA grouped by location. Empty sections are left out. */
export function listSections(entries: readonly EquipmentEntry[]): EquipmentSection[] {
  const attention = entries.filter(needsAttention).sort(compareEntries)
  const rest = entries.filter((e) => !needsAttention(e))
  const sections: EquipmentSection[] = []
  if (attention.length > 0) sections.push({ key: 'attention', entries: attention, groups: [{ location: '', entries: attention }] })
  for (const category of ['lsa', 'ffa'] as const) {
    const inCategory = rest.filter((e) => e.item.category === category)
    if (inCategory.length === 0) continue
    const byLocation = new Map<string, EquipmentEntry[]>()
    for (const e of inCategory) {
      const key = e.item.location.trim()
      byLocation.set(key, [...(byLocation.get(key) ?? []), e])
    }
    const groups = [...byLocation.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : naturalCompare(a, b)))
      .map(([location, list]) => ({ location, entries: list.sort(compareEntries) }))
    sections.push({ key: category, entries: inCategory, groups })
  }
  return sections
}

/** Distinct locations (natural order) and types present, for the Filter sheet. */
export function filterChoices(entries: readonly EquipmentEntry[]): { locations: string[]; types: { key: string; label: string }[] } {
  const locations = [...new Set(entries.map((e) => e.item.location.trim()).filter(Boolean))].sort(naturalCompare)
  const types = new Map<string, string>()
  for (const e of entries) if (!types.has(e.typeKey)) types.set(e.typeKey, e.label)
  return { locations, types: [...types.entries()].map(([key, label]) => ({ key, label })).sort((a, b) => naturalCompare(a.label, b.label)) }
}

// URL <-> filters (so Back, deep links and screenshots keep them)

export function filtersFromSearch(params: URLSearchParams): EquipmentFilters {
  const statuses = (params.get('status') ?? '')
    .split(',')
    .filter((s): s is StatusFilter => (STATUS_FILTERS as readonly string[]).includes(s))
  const cat = params.get('cat')
  return {
    statuses,
    category: cat === 'lsa' || cat === 'ffa' ? cat : 'all',
    locations: params.getAll('loc').filter(Boolean),
    types: params.getAll('type').filter(Boolean),
    query: params.get('q') ?? '',
  }
}

export function filtersToSearch(filters: EquipmentFilters, base: URLSearchParams = new URLSearchParams()): URLSearchParams {
  const params = new URLSearchParams(base)
  for (const key of ['status', 'cat', 'loc', 'type', 'q']) params.delete(key)
  if (filters.statuses.length > 0) params.set('status', filters.statuses.join(','))
  if (filters.category !== 'all') params.set('cat', filters.category)
  for (const loc of filters.locations) params.append('loc', loc)
  for (const type of filters.types) params.append('type', type)
  if (filters.query.trim()) params.set('q', filters.query)
  return params
}

/** Counts by status for the hub: past due (expired or overdue), due soon, in all; flagged apart. */
export function registerSummary(entries: readonly EquipmentEntry[]): { overdue: number; dueSoon: number; flagged: number; total: number; worst: EquipmentEntry | null } {
  let overdue = 0
  let dueSoon = 0
  let flagged = 0
  for (const e of entries) {
    if (e.status.flag) {
      flagged += 1
      continue
    }
    const bucket = statusBucket(e)
    if (bucket === 'overdue') overdue += 1
    else if (bucket === 'due_soon') dueSoon += 1
  }
  const worst = [...entries].filter((e) => e.status.flag === null).sort(compareEntries)[0] ?? null
  return { overdue, dueSoon, flagged, total: entries.length, worst }
}
