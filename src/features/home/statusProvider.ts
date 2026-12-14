/**
 * Where the Dashboard's "Overdue" and "Expiring soon" cards get their items.
 *
 * The default provider returns empty lists. The Home route (DashboardRoute) plugs the sources in
 * without touching the cards: the personal document register and the Planner's job orders
 * (`combineProviders` joins several sources).
 */
import { createContext, useContext, useEffect, useState } from 'react'

import { reportError } from '@/data/platform/errorReporting'
import type { Database } from '@/data/db/Database'
import { selectLocked, useLockStore } from '@/data/security'
import type { Ymd } from '@/domain/types'

/** One thing that needs attention: a certificate, a task… */
export interface DashboardItem {
  id: string
  /** Already translated title ("COC renewal"). */
  title: string
  /** Where it comes from, for the icon, the status words and the link. */
  source: 'certificate' | 'jobOrder' | 'task' | 'other'
  /** Days to the due date; negative when overdue. */
  daysLeft: number
  /** Already translated status words when the source counts in hours ("Overdue 3 h"); else built from `daysLeft`. */
  statusLabel?: string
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
  /**
   * How many records the source tracks, whatever their status. 0 means its register is empty, so Home
   * says "Nothing tracked yet" instead of a green OK it cannot vouch for. Optional: a source without it
   * leaves the tiles' empty state as OK.
   */
  tracked?(query: DashboardItemsQuery): Promise<number>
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
  const counted = providers.filter((p) => typeof p.tracked === 'function')
  return {
    overdue: (q) => merge((p) => p.overdue(q)),
    expiringSoon: (q) => merge((p) => p.expiringSoon(q)),
    ...(counted.length > 0
      ? {
          tracked: async (q: DashboardItemsQuery) => (await Promise.all(counted.map((p) => p.tracked!(q)))).reduce((sum, n) => sum + n, 0),
        }
      : {}),
  }
}

export const DashboardItemsContext = createContext<DashboardItemsProvider>(emptyItemsProvider)

export type ItemsState =
  | { state: 'loading' }
  | { state: 'error' }
  | {
      state: 'ready'
      overdue: DashboardItem[]
      expiringSoon: DashboardItem[]
      /** Records tracked in all (any status), or null when the sources do not say. 0: nothing added yet. */
      tracked: number | null
    }

/**
 * Loads both lists from the provider in context. Re-runs when the ship's date changes, and when the Me
 * lock changes: the provider hides custom document labels while Me is locked, and shows them again
 * once it is unlocked.
 */
export function useDashboardItems(db: Database, today: Ymd, windowMonths: number): ItemsState {
  const provider = useContext(DashboardItemsContext)
  const meLocked = useLockStore(selectLocked('me'))
  const [result, setResult] = useState<{
    key: string
    value: ItemsState
  } | null>(null)
  const key = `${today}|${windowMonths}|${meLocked}`
  useEffect(() => {
    let alive = true
    const query = { db, today, windowMonths }
    Promise.all([provider.overdue(query), provider.expiringSoon(query), provider.tracked ? provider.tracked(query) : Promise.resolve(null)])
      .then(([overdue, expiringSoon, tracked]) => {
        if (alive)
          setResult({
            key,
            value: { state: 'ready', overdue, expiringSoon, tracked },
          })
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'home.items' })
        if (alive) setResult({ key, value: { state: 'error' } })
      })
    return () => {
      alive = false
    }
  }, [provider, db, today, windowMonths, meLocked, key])
  return result && result.key === key ? result.value : result?.value ?? { state: 'loading' }
}
