import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb, useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { getFirstPerson, listCertificates } from '@/data/repositories'
import type { Certificate, Person, Ymd } from '@/domain/types'
import { todayYmd } from '@/lib/dates'

import { type RegisterEntry, toEntry } from './model'

export interface RegisterData {
  person: Person | null
  /** Current records (renewed ones are left out). */
  certificates: Certificate[]
}

export type RegisterLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: RegisterData }

/** The person's current certificates, read once; screens patch the list in memory after saves. */
export function useRegisterData(): {
  load: RegisterLoad
  reload: () => void
  /** Replace or add one record in memory (after a save or a create). Superseded records drop out. */
  upsert: (cert: Certificate) => void
  remove: (id: string) => void
} {
  const db = useDb()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<RegisterLoad>({ state: 'loading' })

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const person = await getFirstPerson(db)
        const certificates = person ? await listCertificates(db, person.id) : []
        if (alive) setLoad({ state: 'ready', data: { person, certificates } })
      } catch (err) {
        reportError(err, { source: 'certificates.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const upsert = useCallback((cert: Certificate) => {
    setLoad((prev) => {
      if (prev.state !== 'ready') return prev
      const others = prev.data.certificates.filter((c) => c.id !== cert.id)
      const certificates = cert.supersededById ? others : [...others, cert]
      return { state: 'ready', data: { ...prev.data, certificates } }
    })
  }, [])
  const remove = useCallback((id: string) => {
    setLoad((prev) => (prev.state === 'ready' ? { state: 'ready', data: { ...prev.data, certificates: prev.data.certificates.filter((c) => c.id !== id) } } : prev))
  }, [])
  return { load, reload, upsert, remove }
}

/** Ship's date and the alert windows, from the settings. */
export function useStatusContext(): { today: Ymd; alerts: { monthsBefore: number[]; onDay: boolean }; language: string } {
  const { settings } = useSettings()
  const { i18n } = useTranslation()
  const today = todayYmd(settings.time.zoneOffsetMinutes)
  return { today, alerts: settings.alerts, language: i18n.language }
}

/** Register entries (status + label) for a list of records. */
export function useEntries(certificates: readonly Certificate[]): RegisterEntry[] {
  const { t } = useTranslation()
  const { today, alerts } = useStatusContext()
  return useMemo(() => certificates.map((c) => toEntry(c, today, alerts, (key) => t(key))), [certificates, today, alerts, t])
}
