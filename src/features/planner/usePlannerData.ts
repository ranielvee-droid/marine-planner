import { useCallback, useEffect, useState } from 'react'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { listJobOrdersInScope, recentGivenBy } from '@/data/repositories/jobOrders'
import type { JobOrder, Person, Ship, ShipAssignment, WatchSchedule } from '@/domain/types'

export interface PlannerData {
  person: Person | null
  assignment: ShipAssignment | null
  ship: Ship | null
  schedule: WatchSchedule | null
  /** The current contract's job orders and those tied to no contract, soonest due first. */
  jobs: JobOrder[]
  /** Who gave recent jobs, most recent first (suggestions for "Given by"). */
  givenBy: string[]
}

export type PlannerLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: PlannerData }

export interface PlannerDataApi {
  load: PlannerLoad
  reload: () => void
  /** Puts a created or saved job into the loaded list (optimistic, no re-read). */
  upsert: (job: JobOrder) => void
  remove: (id: string) => void
}

/** Person, current contract, its ship and watch schedule, and the job orders in scope. */
export function usePlannerData(): PlannerDataApi {
  const db = useDb()
  const repos = useRepos()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<PlannerLoad>({ state: 'loading' })

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const person = await repos.persons.first(db)
        const assignment = person ? await repos.assignments.getCurrent(db, person.id) : null
        const [ship, schedule] = assignment
          ? await Promise.all([repos.ships.get(db, assignment.shipId), repos.watchSchedules.getForAssignment(db, assignment.id)])
          : [null, null]
        const [jobs, givenBy] = person ? await Promise.all([listJobOrdersInScope(db, person.id, assignment?.id ?? null), recentGivenBy(db, person.id)]) : [[], []]
        if (alive) setLoad({ state: 'ready', data: { person, assignment, ship, schedule, jobs, givenBy } })
      } catch (err) {
        reportError(err, { source: 'planner.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const upsert = useCallback((job: JobOrder) => {
    setLoad((prev) => {
      if (prev.state !== 'ready') return prev
      const others = prev.data.jobs.filter((j) => j.id !== job.id)
      const jobs = [...others, job].sort((a, b) => Date.parse(a.due.at) - Date.parse(b.due.at) || a.title.localeCompare(b.title))
      const givenBy = job.givenBy && !prev.data.givenBy.some((g) => g.toLowerCase() === job.givenBy?.toLowerCase()) ? [job.givenBy, ...prev.data.givenBy].slice(0, 6) : prev.data.givenBy
      return { state: 'ready', data: { ...prev.data, jobs, givenBy } }
    })
  }, [])
  const remove = useCallback((id: string) => {
    setLoad((prev) => (prev.state === 'ready' ? { state: 'ready', data: { ...prev.data, jobs: prev.data.jobs.filter((j) => j.id !== id) } } : prev))
  }, [])
  return { load, reload, upsert, remove }
}
