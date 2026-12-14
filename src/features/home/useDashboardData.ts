import { useCallback, useEffect, useState } from 'react'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { listJobOrdersInScope } from '@/data/repositories/jobOrders'
import type { BackupLogEntry, JobOrder, Person, Ship, ShipAssignment, WatchSchedule } from '@/domain/types'

export interface DashboardData {
  person: Person | null
  assignment: ShipAssignment | null
  ship: Ship | null
  schedule: WatchSchedule | null
  /** The current contract's job orders and those tied to no contract (the Planner's scope). */
  jobs: JobOrder[]
}

export type Loadable<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T }

/** Person, current contract, its ship, watch schedule and job orders. `reload()` re-reads them. */
export function useDashboardData(): { result: Loadable<DashboardData>; reload: () => void } {
  const db = useDb()
  const repos = useRepos()
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<Loadable<DashboardData>>({ state: 'loading' })

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const person = await repos.persons.first(db)
        const assignment = person ? await repos.assignments.getCurrent(db, person.id) : null
        const [ship, schedule] = assignment
          ? await Promise.all([repos.ships.get(db, assignment.shipId), repos.watchSchedules.getForAssignment(db, assignment.id)])
          : [null, null]
        const jobs = person ? await listJobOrdersInScope(db, person.id, assignment?.id ?? null) : []
        if (alive) setResult({ state: 'ready', data: { person, assignment, ship, schedule, jobs } })
      } catch (err) {
        reportError(err, { source: 'home.load' })
        if (alive) setResult({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { result, reload }
}

/** Newest successful manual or automatic backup. */
export function useLastBackup(): { result: Loadable<BackupLogEntry | null>; reload: () => void } {
  const db = useDb()
  const repos = useRepos()
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<Loadable<BackupLogEntry | null>>({ state: 'loading' })

  useEffect(() => {
    let alive = true
    Promise.all([repos.backupLog.latest(db, 'manual', { okOnly: true }), repos.backupLog.latest(db, 'auto', { okOnly: true })])
      .then(([manual, auto]) => {
        const newest = [manual, auto].filter((e): e is BackupLogEntry => e !== null).sort((a, b) => (a.at < b.at ? 1 : -1))[0] ?? null
        if (alive) setResult({ state: 'ready', data: newest })
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'home.backupLog' })
        if (alive) setResult({ state: 'error' })
      })
    return () => {
      alive = false
    }
  }, [db, repos, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { result, reload }
}
