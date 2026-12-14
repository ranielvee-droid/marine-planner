import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb, useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { getFirstPerson } from '@/data/repositories'
import { getCurrentShip } from '@/data/ship/register'
import type { ShipDueSoon } from '@/domain/shipDue'
import type { Person, Ship, Ymd } from '@/domain/types'
import { todayYmd } from '@/lib/dates'

export type ShipContextLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; ship: Ship | null; person: Person | null }

/**
 * The ship whose register the screen shows (the current contract's ship: ship records belong to a
 * ship, never to the person) and the person, whose name fills "Performed by".
 */
export function useShipContext(): { load: ShipContextLoad; reload: () => void } {
  const db = useDb()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<ShipContextLoad>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [ship, person] = await Promise.all([getCurrentShip(db), getFirstPerson(db)])
        if (alive) setLoad({ state: 'ready', ship, person })
      } catch (err) {
        reportError(err, { source: 'ship.context' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, version])
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { load, reload }
}

/**
 * Ship's date, the ship's own "due soon" rule (lead decision 9: `shipAlerts.dueSoon`, never the
 * personal document windows) and the ship's zone offset, from the settings.
 */
export function useShipClock(): { today: Ymd; dueSoon: ShipDueSoon; zoneOffsetMinutes: number; language: string } {
  const { settings } = useSettings()
  const { i18n } = useTranslation()
  return { today: todayYmd(settings.time.zoneOffsetMinutes), dueSoon: settings.shipAlerts.dueSoon, zoneOffsetMinutes: settings.time.zoneOffsetMinutes, language: i18n.language }
}

/** `HH:mm` in ship time now. */
export function shipTimeNow(zoneOffsetMinutes: number, now: Date = new Date()): string {
  const ship = new Date(now.getTime() + zoneOffsetMinutes * 60_000)
  return `${String(ship.getUTCHours()).padStart(2, '0')}:${String(ship.getUTCMinutes()).padStart(2, '0')}`
}
