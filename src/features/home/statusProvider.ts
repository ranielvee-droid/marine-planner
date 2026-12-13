/**
 * Where the Dashboard's "Overdue" and "Expiring soon" cards get their items.
 *
 * Phase 1 has no certificates or tasks yet, so the default provider returns empty lists. Phase 2
 * plugs real sources in without touching the cards: wrap the app (or the Dashboard route) in
 * `<DashboardItemsContext.Provider value={combineProviders(certificatesProvider, tasksProvider)}>`.
 */
import { createContext, useContext, useEffect, useState } from 'react'

import { reportError } from '@/data/platform/errorReporting'
import type { Database } from '@/data/db/Database'
import type { Ymd } from '@/domain/types'

/** One thing that needs attention: a certificate, a task, an LSA item… */
export interface DashboardItem {
  id: string
  /** Already translated title ("COC renewal"). */
  title: string
  /** Where it comes from, for the icon and the link. */
  source: 'certificate' | 'task' | 'other'
  /** Days to the due date; negative when overdue. */
  daysLeft: number
  /** In-app route that opens the item. */
  href?: string
}

export interface DashboardItemsQuery {
  db: Database
  /** Ship's date (`time.zoneOffsetMinutes`). */
  today: Ymd
  /** Months that count as "expiring soon" (largest of `alerts.monthsBefore`). */
  windowMonths: number
}

export interface DashboardItemsProvider {
  overdue(query: DashboardItemsQuery): Promise<DashboardItem[]>
  expiringSoon(query: DashboardItemsQuery): Promise<DashboardItem[]>
}

/** Phase 1: nothing tracked yet. */
export const emptyItemsProvider: DashboardItemsProvider = {
  overdue: async () => [],
  expiringSoon: async () => [],
}

/** Merges several sources; items are sorted most urgent first. */
export function combineProviders(...providers: DashboardItemsProvider[]): DashboardItemsProvider {
  const merge = async (pick: (p: DashboardItemsProvider) => Promise<DashboardItem[]>): Promise<DashboardItem[]> =>
    (await Promise.all(providers.map(pick))).flat().sort((a, b) => a.daysLeft - b.daysLeft)
  return {
    overdue: (q) => merge((p) => p.overdue(q)),
    expiringSoon: (q) => merge((p) => p.expiringSoon(q)),
  }
}

export const DashboardItemsContext = createContext<DashboardItemsProvider>(emptyItemsProvider)

export type ItemsState = { state: 'loading' } | { state: 'error' } | { state: 'ready'; overdue: DashboardItem[]; expiringSoon: DashboardItem[] }

/** Loads both lists from the provider in context. Re-runs when the ship's date changes. */
export function useDashboardItems(db: Database, today: Ymd, windowMonths: number): ItemsState {
  const provider = useContext(DashboardItemsContext)
  const [result, setResult] = useState<{ key: string; value: ItemsState } | null>(null)
  const key = `${today}|${windowMonths}`
  useEffect(() => {
    let alive = true
    const query = { db, today, windowMonths }
    Promise.all([provider.overdue(query), provider.expiringSoon(query)])
      .then(([overdue, expiringSoon]) => {
        if (alive) setResult({ key, value: { state: 'ready', overdue, expiringSoon } })
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'home.items' })
        if (alive) setResult({ key, value: { state: 'error' } })
      })
    return () => {
      alive = false
    }
  }, [provider, db, today, windowMonths, key])
  return result && result.key === key ? result.value : (result?.value ?? { state: 'loading' })
}
