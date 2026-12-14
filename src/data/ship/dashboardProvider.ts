/**
 * Dashboard source for the ship's register: implements `DashboardItemsProvider`
 * (`src/features/home/statusProvider.ts`) for the current ship (the ship of the current contract).
 * Not wired in here; the Home feature does:
 *
 *   <DashboardItemsContext.Provider value={combineProviders(certificatesProvider, shipProvider)}>
 *
 * - overdue: equipment dues past their date (expired or overdue), expired ship certificates, the
 *   latest missed survey window (when no later window was done), overdue checklists.
 * - expiringSoon: equipment dues inside the window, ship certificates inside the window, open survey
 *   windows (daysLeft = days to the closing date) and windows opening within 30 days (daysLeft =
 *   days to the opening), checklists due soon or never done (daysLeft 0).
 * - tracked: equipment items + ship certificates + checklist templates of the current ship.
 * - Equipment flagged out of service or landed for service is left out (shown in the register).
 * - Checklists follow the `checklists.showOnHome` setting (read at each query) unless overridden.
 * - "Due soon" follows the ship's own rule (`shipAlerts.dueSoon`, lead decision 9, read at each query),
 *   not the personal document windows (`query.windowMonths` is not used for ship records).
 * - Ship records are not personal: nothing here depends on the Me lock.
 *
 * `source` is 'other' (the kit's union has no ship value yet); `shipSource` says which kind it is
 * so Home can pick the icon. Ids are prefixed (`lsa-due:`, `ship-cert:`, `survey:`, `checklist:`)
 * so they never clash with personal certificates.
 */
import type { DashboardItem, DashboardItemsProvider, DashboardItemsQuery } from '@/features/home/statusProvider'
import { getSetting } from '@/data/repositories/settings'
import type { Executor } from '@/data/repositories/_shared'
import { dueLabel, lsaTypeLabel, shipCertificateLabel } from '@/domain/shipPresets'
import { DEFAULT_SHIP_DUE_SOON, type DueWindowRule, type ExpiringEntry, attentionWindows, checklistDue, dueStatus, shipCertificateStatus, surveyWindows } from '@/domain/shipDue'
import type { LsaDue, LsaItem, ShipCertificate } from '@/domain/types'
import { i18n } from '@/i18n'
import { type ShipRegisterSnapshot, getCurrentShipId, loadShipRegister, shipCertificateHref, shipChecklistHref, shipEquipmentHref } from './register'

export type ShipDashboardSource = 'equipment' | 'ship_certificate' | 'survey_window' | 'checklist'

/** A dashboard item with the ship-record kind (for the icon) and its status word. */
export interface ShipDashboardItem extends DashboardItem {
  source: 'other'
  shipSource: ShipDashboardSource
  /** Status word of the record (`DueStatusWord`, certificate status, survey window or checklist status). */
  status: string
}

/** Upcoming survey windows show on Home this many days before they open. */
export const SURVEY_OPENING_SOON_DAYS = 30

export interface ShipProviderOptions {
  /** Which ship: default the current ship, read at each query. */
  shipId?: string | null | ((db: Executor) => Promise<string | null>)
  /** Include checklists; default: the `checklists.showOnHome` setting. */
  showChecklists?: boolean
  /** The "due soon" rule; default: the `shipAlerts.dueSoon` setting. */
  rule?: DueWindowRule
  /** Translate function; default i18next. */
  t?: (key: string, options?: Record<string, unknown>) => string
}

type T = NonNullable<ShipProviderOptions['t']>
const defaultT: T = (key, options) => i18n.t(key, options ?? {})

export function equipmentTitle(item: LsaItem, due: LsaDue, t: T): string {
  const label = lsaTypeLabel(item, (k) => t(k))
  const what = dueLabel(due, (k) => t(k))
  const location = item.location.trim()
  return location ? t('shipregister:dashboard.equipmentAt', { item: label, location, due: what }) : t('shipregister:dashboard.equipment', { item: label, due: what })
}

export function certificateTitle(cert: ShipCertificate, t: T): string {
  return shipCertificateLabel(cert, (k) => t(k))
}

interface Buckets {
  overdue: ShipDashboardItem[]
  expiringSoon: ShipDashboardItem[]
}

/** Pure: sorts one ship's register into the two Home lists. Exported for tests and previews. */
export function shipDashboardBuckets(
  register: ShipRegisterSnapshot,
  query: Pick<DashboardItemsQuery, 'today'>,
  showChecklists: boolean,
  t: T,
  rule: DueWindowRule = DEFAULT_SHIP_DUE_SOON,
): Buckets {
  const { today } = query
  const out: Buckets = { overdue: [], expiringSoon: [] }
  const push = (bucket: keyof Buckets, item: ShipDashboardItem): void => {
    out[bucket].push(item)
  }

  for (const { item, dues } of register.items) {
    if (item.statusOverride !== 'none') continue
    for (const due of dues) {
      const s = dueStatus(due, today, rule)
      if (s.daysLeft === null) continue
      const entry: ShipDashboardItem = {
        id: `lsa-due:${due.id}`,
        title: equipmentTitle(item, due, t),
        source: 'other',
        shipSource: 'equipment',
        status: s.status,
        daysLeft: s.daysLeft,
        href: shipEquipmentHref(item.id),
      }
      if (s.status === 'expired' || s.status === 'overdue') push('overdue', entry)
      else if (s.status === 'due_soon') push('expiringSoon', entry)
    }
  }

  for (const cert of register.certificates) {
    const s = shipCertificateStatus(cert, today, rule)
    if (s.daysLeft !== null && (s.status === 'expired' || s.status === 'expiring_soon')) {
      push(s.status === 'expired' ? 'overdue' : 'expiringSoon', {
        id: `ship-cert:${cert.id}`,
        title: certificateTitle(cert, t),
        source: 'other',
        shipSource: 'ship_certificate',
        status: s.status,
        daysLeft: s.daysLeft,
        href: shipCertificateHref(cert.id),
      })
    }
    for (const w of attentionWindows(surveyWindows(cert, today))) {
      const title = t(w.intermediate ? 'shipregister:dashboard.intermediateWindow' : 'shipregister:dashboard.surveyWindow', { certificate: certificateTitle(cert, t) })
      const base = { id: `survey:${cert.id}:${w.index}`, title, source: 'other' as const, shipSource: 'survey_window' as const, status: w.status, href: shipCertificateHref(cert.id) }
      if (w.status === 'missed') push('overdue', { ...base, daysLeft: w.daysToClose })
      else if (w.status === 'open') push('expiringSoon', { ...base, daysLeft: w.daysToClose })
      else if (w.status === 'upcoming' && w.daysToOpen <= SURVEY_OPENING_SOON_DAYS) push('expiringSoon', { ...base, daysLeft: w.daysToOpen })
    }
  }

  if (showChecklists) {
    for (const { template, lastRecord } of register.checklists) {
      const s = checklistDue(template, lastRecord, today)
      const entry: ShipDashboardItem = {
        id: `checklist:${template.id}`,
        title: t('shipregister:dashboard.checklist', { title: template.title }),
        source: 'other',
        shipSource: 'checklist',
        status: s.status,
        daysLeft: s.daysLeft,
        href: shipChecklistHref(template.id),
      }
      if (s.status === 'overdue') push('overdue', entry)
      else if (s.status === 'due_soon' || s.status === 'never_done') push('expiringSoon', entry)
    }
  }
  const byDays = (a: DashboardItem, b: DashboardItem): number => a.daysLeft - b.daysLeft || a.id.localeCompare(b.id)
  out.overdue.sort(byDays)
  out.expiringSoon.sort(byDays)
  return out
}

/** The route of an `expiringWithin` entry (reports, the "Expiring" screen). */
export function expiringEntryHref(entry: Pick<ExpiringEntry, 'source' | 'refId'>): string {
  if (entry.source === 'equipment') return shipEquipmentHref(entry.refId)
  if (entry.source === 'checklist') return shipChecklistHref(entry.refId)
  return shipCertificateHref(entry.refId)
}

export function createShipProvider(options: ShipProviderOptions = {}): DashboardItemsProvider {
  const t = options.t ?? defaultT
  const resolveShip = async (db: Executor): Promise<string | null> => {
    if (typeof options.shipId === 'function') return options.shipId(db)
    if (options.shipId !== undefined) return options.shipId
    return getCurrentShipId(db)
  }
  const buckets = async (query: DashboardItemsQuery): Promise<Buckets> => {
    const shipId = await resolveShip(query.db)
    const register = shipId ? await loadShipRegister(query.db, shipId) : null
    if (!register) return { overdue: [], expiringSoon: [] }
    const show = options.showChecklists ?? (await getSetting(query.db, 'checklists')).showOnHome
    const rule = options.rule ?? (await getSetting(query.db, 'shipAlerts')).dueSoon
    return shipDashboardBuckets(register, query, show, t, rule)
  }
  return {
    overdue: async (query) => (await buckets(query)).overdue,
    expiringSoon: async (query) => (await buckets(query)).expiringSoon,
    tracked: async (query) => {
      const shipId = await resolveShip(query.db)
      if (!shipId) return 0
      const rows = await query.db.query<{ n: number }>(
        `SELECT (SELECT COUNT(*) FROM lsa_item WHERE ship_id = ?) + (SELECT COUNT(*) FROM ship_certificate WHERE ship_id = ?) + (SELECT COUNT(*) FROM checklist_template WHERE ship_id = ?) AS n`,
        [shipId, shipId, shipId],
      )
      return Number(rows[0]?.n ?? 0)
    },
  }
}

/** Default instance: the current ship, i18next labels, checklists per the setting. */
export const shipProvider: DashboardItemsProvider = createShipProvider()
