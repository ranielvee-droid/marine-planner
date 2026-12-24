import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useDb, useRepos } from '@/app/providers'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import type { RestDayInput } from '@/data/repositories'
import type { Person, RestDay, Ship, ShipAssignment, WatchSchedule, Ymd } from '@/domain/types'

export interface RestData {
  person: Person | null
  assignment: ShipAssignment | null
  ship: Ship | null
  schedule: WatchSchedule | null
  days: RestDay[]
}

export type RestLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: RestData }

export interface RestDataApi {
  load: RestLoad
  reload: () => void
  save: (input: Omit<RestDayInput, 'personId' | 'assignmentId'>) => Promise<RestDay>
  /** Records days that have none yet. */
  fill: (inputs: readonly Omit<RestDayInput, 'personId' | 'assignmentId'>[]) => Promise<RestDay[]>
  /** The remark or the ship's time of a day; its work stays as it is. */
  patch: (id: string, patch: { comment?: string | null; offsetMinutes?: number }) => Promise<RestDay>
  confirm: (id: string) => Promise<RestDay>
  remove: (id: string) => Promise<void>
  /** Puts days back exactly as they were (Undo). */
  restore: (days: readonly RestDay[]) => Promise<void>
}

const byTime = (a: RestDay, b: RestDay): number => a.day.localeCompare(b.day) || b.offsetMinutes - a.offsetMinutes

/** Person, contract, ship, watches and the recorded days from `from` to `to`, with the ways to change them. */
export function useRestData(from: Ymd, to: Ymd): RestDataApi {
  const db = useDb()
  const repos = useRepos()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<RestLoad>({ state: 'loading' })
  const owner = useRef<{ personId: string; assignmentId: string | null } | null>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const person = await repos.persons.first(db)
        const assignment = person ? await repos.assignments.getCurrent(db, person.id) : null
        const [ship, schedule, days] = await Promise.all([
          assignment ? repos.ships.get(db, assignment.shipId) : null,
          assignment ? repos.watchSchedules.getForAssignment(db, assignment.id) : null,
          person ? repos.restDays.list(db, person.id, from, to) : [],
        ])
        if (!alive) return
        owner.current = person ? { personId: person.id, assignmentId: assignment?.id ?? null } : null
        setLoad({ state: 'ready', data: { person, assignment, ship, schedule, days } })
      } catch (err) {
        reportError(err, { source: 'rest.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, from, to, version])

  const change = useCallback(
    (removed: readonly string[], added: readonly RestDay[]) => {
      setLoad((prev) => {
        if (prev.state !== 'ready') return prev
        const gone = new Set([...removed, ...added.map((d) => d.id)])
        const days = [...prev.data.days.filter((d) => !gone.has(d.id)), ...added].sort(byTime)
        return { state: 'ready', data: { ...prev.data, days } }
      })
      requestAlertsReschedule(db)
    },
    [db],
  )
  const withOwner = useCallback((input: Omit<RestDayInput, 'personId' | 'assignmentId'>): RestDayInput => {
    if (!owner.current) throw new Error('No person to record rest hours for')
    return { ...input, ...owner.current }
  }, [])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return useMemo(
    () => ({
      load,
      reload,
      save: async (input) => {
        const day = await repos.restDays.save(db, withOwner(input))
        change([], [day])
        return day
      },
      fill: async (inputs) => {
        const days = await repos.restDays.fill(db, inputs.map(withOwner))
        change([], days)
        return days
      },
      patch: async (id, patch) => {
        const day = await repos.restDays.patch(db, id, patch)
        change([], [day])
        return day
      },
      confirm: async (id) => {
        const day = await repos.restDays.confirm(db, id)
        change([], [day])
        return day
      },
      remove: async (id) => {
        await repos.restDays.delete(db, id)
        change([id], [])
      },
      restore: async (days) => {
        await repos.restDays.restore(db, days)
        change([], days)
      },
    }),
    [load, reload, db, repos, withOwner, change],
  )
}
