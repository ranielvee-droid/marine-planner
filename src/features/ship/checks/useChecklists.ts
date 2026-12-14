import { useCallback, useEffect, useMemo, useState } from 'react'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { listChecklistDrafts, listChecklistTemplatesWithLastRecord } from '@/data/repositories'
import type { ChecklistDraft } from '@/domain/checklistRun'
import type { ChecklistRecord, ChecklistTemplate } from '@/domain/types'

import { type ChecklistEntry, buildEntries, sortByDue } from './model'
import { useShipClock } from './useShipContext'

type Rows = { rows: Array<{ template: ChecklistTemplate; lastRecord: ChecklistRecord | null }>; drafts: ChecklistDraft[] }
export type ChecklistsLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; entries: ChecklistEntry[] }

/** The ship's checklists with their last record, next due and any unsaved run, the due one first. */
export function useChecklists(shipId: string | null): { load: ChecklistsLoad; reload: () => void } {
  const db = useDb()
  const { today } = useShipClock()
  const [version, setVersion] = useState(0)
  const [data, setData] = useState<{ state: 'loading' } | { state: 'error' } | { state: 'ready'; rows: Rows }>({ state: 'loading' })
  useEffect(() => {
    if (!shipId) return
    let alive = true
    void (async () => {
      try {
        const [rows, drafts] = await Promise.all([listChecklistTemplatesWithLastRecord(db, shipId), listChecklistDrafts(db, shipId)])
        if (alive) setData({ state: 'ready', rows: { rows, drafts } })
      } catch (err) {
        reportError(err, { source: 'checklists.load' })
        if (alive) setData({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, shipId, version])
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const load = useMemo<ChecklistsLoad>(() => {
    if (!shipId) return { state: 'ready', entries: [] }
    if (data.state !== 'ready') return data
    return { state: 'ready', entries: sortByDue(buildEntries(data.rows.rows, data.rows.drafts, today)) }
  }, [data, today, shipId])
  return { load, reload }
}
