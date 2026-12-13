import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'

import { useDb, useRepos } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import type {
  BankAccount,
  Certificate,
  Employer,
  HomeLeavePlan,
  NextOfKin,
  Person,
  PersonProfile,
  SeaServiceEntry,
  Ship,
  ShipAssignment,
} from '@/domain/types'

/** Everything the Me screens read: one person and their records (small; read in one go). */
export interface MeData {
  person: Person | null
  profile: PersonProfile | null
  assignments: ShipAssignment[]
  ships: Ship[]
  entries: SeaServiceEntry[]
  kin: NextOfKin[]
  employers: Employer[]
  bank: BankAccount[]
  leavePlans: HomeLeavePlan[]
  certificates: Certificate[]
}

export type MeLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: MeData }

export function emptyMeData(): MeData {
  return { person: null, profile: null, assignments: [], ships: [], entries: [], kin: [], employers: [], bank: [], leavePlans: [], certificates: [] }
}

/** Loads the Me data once; `reload` reads it again, `patch` updates it in memory after a save. */
export function useMeData(): { load: MeLoad; reload: () => void; patch: (fn: (data: MeData) => MeData) => void } {
  const db = useDb()
  const repos = useRepos()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<MeLoad>({ state: 'loading' })

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [person, ships] = await Promise.all([repos.persons.first(db), repos.ships.list(db)])
        if (!person) {
          if (alive) setLoad({ state: 'ready', data: { ...emptyMeData(), ships } })
          return
        }
        const [profile, assignments, entries, kin, employers, bank, leavePlans, certificates] = await Promise.all([
          repos.personProfiles.get(db, person.id),
          repos.assignments.listForPerson(db, person.id),
          repos.seaServiceEntries.list(db, person.id),
          repos.nextOfKin.list(db, person.id),
          repos.employers.list(db, person.id),
          repos.bankAccounts.list(db, person.id),
          repos.homeLeavePlans.list(db, person.id),
          repos.certificates.list(db, person.id),
        ])
        if (alive) setLoad({ state: 'ready', data: { person, profile, assignments, ships, entries, kin, employers, bank, leavePlans, certificates } })
      } catch (err) {
        reportError(err, { source: 'me.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const patch = useCallback((fn: (data: MeData) => MeData) => setLoad((l) => (l.state === 'ready' ? { state: 'ready', data: fn(l.data) } : l)), [])
  return { load, reload, patch }
}

/** What the Me layout hands to each section (react-router outlet context). */
export interface MeContext {
  data: MeData
  reload: () => void
  patch: (fn: (data: MeData) => MeData) => void
  /** Ship's date. */
  today: string
  language: string
  /** Autosave debounce (tests pass 0). */
  autosaveDelay?: number
  /** True when the sections list is beside this section (tablet). */
  besideList: boolean
}

export function useMe(): MeContext {
  return useOutletContext<MeContext>()
}

/** Replaces the item with the same id, or appends it. */
export function upsertById<T extends { id: string }>(list: readonly T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
}

let sheetSeq = 0
/** A fresh key so each opening of an edit sheet starts from the stored values. */
export function nextSheetKey(): number {
  sheetSeq += 1
  return sheetSeq
}
