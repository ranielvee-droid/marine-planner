import { useCallback, useEffect, useState } from 'react'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import type { Person, Ship, ShipAssignment, WatchSchedule } from '@/domain/types'

export interface ShipData {
  person: Person | null
  ships: Ship[]
  /** The person's contracts, current first, then newest sign-on. */
  assignments: ShipAssignment[]
  /** Watch schedule of the current contract. */
  schedule: WatchSchedule | null
}

export type ShipLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: ShipData }

export function useShipData(): {
  load: ShipLoad
  reload: () => void
  /** Replace one ship / contract / the schedule in memory after a save (no re-read). */
  patch: (fn: (data: ShipData) => ShipData) => void
} {
  const db = useDb()
  const repos = useRepos()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<ShipLoad>({ state: 'loading' })

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [person, ships] = await Promise.all([repos.persons.first(db), repos.ships.list(db)])
        const assignments = person ? await repos.assignments.listForPerson(db, person.id) : []
        const current = assignments.find((a) => a.isCurrent)
        const schedule = current ? await repos.watchSchedules.getForAssignment(db, current.id) : null
        if (alive) setLoad({ state: 'ready', data: { person, ships, assignments, schedule } })
      } catch (err) {
        reportError(err, { source: 'ship.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const patch = useCallback((fn: (data: ShipData) => ShipData) => {
    setLoad((prev) => (prev.state === 'ready' ? { state: 'ready', data: fn(prev.data) } : prev))
  }, [])
  return { load, reload, patch }
}

/** Which ship the screen shows: the one in the URL, else the current contract's, else the first. */
export function pickShipId(data: ShipData, fromUrl: string | undefined): string | null {
  if (fromUrl && data.ships.some((s) => s.id === fromUrl)) return fromUrl
  const current = data.assignments.find((a) => a.isCurrent)
  if (current && data.ships.some((s) => s.id === current.shipId)) return current.shipId
  return data.ships[0]?.id ?? null
}
