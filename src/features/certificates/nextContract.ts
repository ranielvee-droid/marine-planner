import { useEffect, useState } from 'react'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { getCurrentAssignment, getFirstPerson, getHomeLeavePlanForAssignment, getLatestHomeLeavePlan, listCertificates } from '@/data/repositories'
import { type NextContractIssue, documentsForNextContract } from '@/domain/expiry'
import { homeLeaveSummary } from '@/domain/homeLeave'
import type { Certificate, Ymd } from '@/domain/types'

/** What the check measures against: the current contract's planned sign-off, or the next joining date. */
export type CheckBasis = 'signoff' | 'joining'

export interface CheckDates {
  /** Planned sign-off of the current contract (null when not on board or not planned). */
  signOff: Ymd | null
  /** Target joining date of the home-leave plan (else the day after the leave). */
  joining: Ymd | null
  onBoard: boolean
}

/** On board: the planned sign-off; at home: the next joining; else whichever date exists. */
export function defaultBasis(dates: CheckDates): CheckBasis | null {
  if (dates.onBoard && dates.signOff) return 'signoff'
  if (dates.joining) return 'joining'
  if (dates.signOff) return 'signoff'
  return null
}

/** The basis to use: the one asked for (URL) when its date exists, else the default. */
export function resolveBasis(asked: string | null, dates: CheckDates): CheckBasis | null {
  if (asked === 'signoff' && dates.signOff) return 'signoff'
  if (asked === 'joining' && dates.joining) return 'joining'
  return defaultBasis(dates)
}

export function checkDate(basis: CheckBasis | null, dates: CheckDates): Ymd | null {
  return basis === 'signoff' ? dates.signOff : basis === 'joining' ? dates.joining : null
}

export interface NextContractData {
  personId: string | null
  certificates: Certificate[]
  dates: CheckDates
}

export type NextContractLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: NextContractData }

/** Reads the person's current documents, the current contract and the home-leave plan. */
export function useNextContractData(today: Ymd, personId?: string): { load: NextContractLoad; reload: () => void } {
  const db = useDb()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<NextContractLoad>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const person = personId ? { id: personId } : await getFirstPerson(db)
        if (!person) {
          if (alive) setLoad({ state: 'ready', data: { personId: null, certificates: [], dates: { signOff: null, joining: null, onBoard: false } } })
          return
        }
        const [certificates, current] = await Promise.all([listCertificates(db, person.id), getCurrentAssignment(db, person.id)])
        const plan = (current ? await getHomeLeavePlanForAssignment(db, current.id) : null) ?? (await getLatestHomeLeavePlan(db, person.id))
        const joining = plan ? homeLeaveSummary(plan, today).documentsCheckDate : null
        const dates: CheckDates = { signOff: current?.plannedSignOffDate ?? null, joining, onBoard: current !== null }
        if (alive) setLoad({ state: 'ready', data: { personId: person.id, certificates, dates } })
      } catch (err) {
        reportError(err, { source: 'certificates.nextContract' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, today, personId, version])
  return { load, reload: () => setVersion((v) => v + 1) }
}

export function nextContractIssues(certificates: readonly Certificate[], until: Ymd | null, today: Ymd): NextContractIssue<Certificate>[] {
  return until ? documentsForNextContract(certificates, until, { today }) : []
}
