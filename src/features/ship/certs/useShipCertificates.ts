import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { listShipCertificates } from '@/data/repositories'
import type { ShipCertificate } from '@/domain/types'
import { useShipClock } from '@/features/ship/checks/useShipContext'

import { type ShipCertEntry, toEntry } from './model'

export type ShipCertsLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; entries: ShipCertEntry[] }

/** The ship's certificates (soonest expiry first) with status and survey windows; patched in memory after saves. */
export function useShipCertificates(shipId: string | null): {
  load: ShipCertsLoad
  reload: () => void
  upsert: (cert: ShipCertificate) => void
  remove: (id: string) => void
} {
  const db = useDb()
  const { t } = useTranslation()
  const { today, dueSoon } = useShipClock()
  const [version, setVersion] = useState(0)
  const [data, setData] = useState<{ state: 'loading' } | { state: 'error' } | { state: 'ready'; certs: ShipCertificate[] }>({ state: 'loading' })
  useEffect(() => {
    if (!shipId) return
    let alive = true
    listShipCertificates(db, shipId)
      .then((certs) => {
        if (alive) setData({ state: 'ready', certs })
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'shipCertificates.load' })
        if (alive) setData({ state: 'error' })
      })
    return () => {
      alive = false
    }
  }, [db, shipId, version])
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const upsert = useCallback((cert: ShipCertificate) => {
    setData((prev) => {
      if (prev.state !== 'ready') return prev
      const exists = prev.certs.some((c) => c.id === cert.id)
      return { state: 'ready', certs: exists ? prev.certs.map((c) => (c.id === cert.id ? cert : c)) : [...prev.certs, cert] }
    })
  }, [])
  const remove = useCallback((id: string) => {
    setData((prev) => (prev.state === 'ready' ? { state: 'ready', certs: prev.certs.filter((c) => c.id !== id) } : prev))
  }, [])
  const load = useMemo<ShipCertsLoad>(() => {
    if (!shipId) return { state: 'ready', entries: [] }
    if (data.state !== 'ready') return data
    return { state: 'ready', entries: [...data.certs].sort(byExpiry).map((c) => toEntry(c, today, dueSoon, (k) => t(k))) }
  }, [data, shipId, today, dueSoon, t])
  return { load, reload, upsert, remove }
}

/** Soonest expiry first; "No expiry" and undated last (the repository's order, kept after in-memory saves). */
function byExpiry(a: ShipCertificate, b: ShipCertificate): number {
  const ka = a.noExpiry || !a.expiryDate ? '9999' : a.expiryDate
  const kb = b.noExpiry || !b.expiryDate ? '9999' : b.expiryDate
  return ka < kb ? -1 : ka > kb ? 1 : 0
}
