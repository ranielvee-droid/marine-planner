import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb, useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { getFirstPerson, type LsaItemWithDues } from '@/data/repositories'
import { type DefectRecordLink, listDefectRecordLinks } from '@/data/ship/defectLinks'
import { getCurrentShipId, loadShipRegister, type ShipRegisterSnapshot } from '@/data/ship/register'
import { DEFAULT_SHIP_DUE_SOON, type ShipDueSoon } from '@/domain/shipDue'
import type { Defect, Person, Ymd } from '@/domain/types'
import { todayYmd } from '@/lib/dates'

/** The current ship's register, the person (for "Done by") and where each defect came from. */
export interface ShipRegisterData extends ShipRegisterSnapshot {
  person: Person | null
  /** Checklist lines that found a defect, by line id. */
  links: Map<string, DefectRecordLink>
}

export type ShipRegisterLoad =
  | { state: 'loading' }
  | { state: 'error' }
  /** `data` is null when there is no current ship (no contract yet): the screens offer to add one. */
  | { state: 'ready'; data: ShipRegisterData | null }

export interface ShipRegisterApi {
  load: ShipRegisterLoad
  /** Read everything again (after a create or delete elsewhere). */
  reload: () => void
  /** Put one item (with its dues) in place after a save, without a re-read. */
  upsertItem: (entry: LsaItemWithDues) => void
  removeItem: (id: string) => void
  upsertDefect: (defect: Defect) => void
  removeDefect: (id: string) => void
}

/**
 * The register of the current ship: the ship of the current contract (ship records belong to the
 * ship, never to the person). A new contract on another ship shows that ship's register.
 */
export function useShipRegister(): ShipRegisterApi {
  const db = useDb()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<ShipRegisterLoad>({ state: 'loading' })

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [shipId, person] = await Promise.all([getCurrentShipId(db), getFirstPerson(db)])
        const snapshot = shipId ? await loadShipRegister(db, shipId) : null
        const links = snapshot ? await listDefectRecordLinks(db, snapshot.ship.id) : new Map<string, DefectRecordLink>()
        if (alive) setLoad({ state: 'ready', data: snapshot ? { ...snapshot, person, links } : null })
      } catch (err) {
        reportError(err, { source: 'ship.register' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, version])

  const patch = useCallback((fn: (data: ShipRegisterData) => ShipRegisterData) => {
    setLoad((prev) => (prev.state === 'ready' && prev.data ? { state: 'ready', data: fn(prev.data) } : prev))
  }, [])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const upsertItem = useCallback(
    (entry: LsaItemWithDues) =>
      patch((d) => {
        const found = d.items.some((x) => x.item.id === entry.item.id)
        return { ...d, items: found ? d.items.map((x) => (x.item.id === entry.item.id ? entry : x)) : [...d.items, entry] }
      }),
    [patch],
  )
  const removeItem = useCallback((id: string) => patch((d) => ({ ...d, items: d.items.filter((x) => x.item.id !== id) })), [patch])
  const upsertDefect = useCallback(
    (defect: Defect) =>
      patch((d) => {
        const found = d.defects.some((x) => x.id === defect.id)
        return { ...d, defects: found ? d.defects.map((x) => (x.id === defect.id ? defect : x)) : [defect, ...d.defects] }
      }),
    [patch],
  )
  const removeDefect = useCallback((id: string) => patch((d) => ({ ...d, defects: d.defects.filter((x) => x.id !== id) })), [patch])

  return { load, reload, upsertItem, removeItem, upsertDefect, removeDefect }
}

/** Ship's date, the ship "due soon" rule (lead decision 9) and the UI language. */
export function useShipClock(): { today: Ymd; rule: ShipDueSoon; language: string } {
  const { settings } = useSettings()
  const { i18n } = useTranslation()
  return {
    today: todayYmd(settings.time.zoneOffsetMinutes),
    rule: settings.shipAlerts.dueSoon ?? DEFAULT_SHIP_DUE_SOON,
    language: i18n.language,
  }
}
