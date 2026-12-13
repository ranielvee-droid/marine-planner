import { useCallback, useRef, useState } from 'react'

import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { AutosaveStatus } from '@/design/components'

/**
 * Status for controls that save on one committed change (date sheets, segmented choices, selects):
 * saving, then saved or "Not saved – retry". The retry repeats the last save.
 */
export function useSaveStatus(source: string): { status: AutosaveStatus; run: (save: () => Promise<void>) => Promise<boolean>; retry: () => void } {
  const [status, setStatus] = useState<AutosaveStatus>('idle')
  const last = useRef<(() => Promise<void>) | null>(null)

  const run = useCallback(
    async (save: () => Promise<void>): Promise<boolean> => {
      last.current = save
      setStatus('saving')
      try {
        await save()
        setStatus('saved')
        return true
      } catch (err) {
        reportError(err, { source })
        setStatus('error')
        void haptics.error()
        return false
      }
    },
    [source],
  )

  const retry = useCallback(() => {
    const save = last.current
    if (save) void run(save)
  }, [run])

  return { status, run, retry }
}

/**
 * A record edited field by field before it exists: the first save creates it (once, even when
 * two fields save at the same moment), later saves update it.
 */
export function useLazyRecord<R extends { id: string }, P>(options: {
  record: R | null
  create: (patch: P) => Promise<R>
  update: (id: string, patch: P) => Promise<R>
  onSaved: (record: R) => void
}): (patch: P) => Promise<void> {
  const { record, create, update, onSaved } = options
  const pending = useRef<Promise<R> | null>(null)
  const idRef = useRef<string | null>(null)

  return useCallback(
    async (patch: P): Promise<void> => {
      if (idRef.current === null && record) idRef.current = record.id
      if (idRef.current === null) {
        if (!pending.current) {
          pending.current = create(patch)
          try {
            const created = await pending.current
            idRef.current = created.id
            onSaved(created)
            return
          } finally {
            pending.current = null
          }
        }
        await pending.current.catch(() => undefined)
        if (idRef.current === null) throw new Error('The record could not be created')
      }
      onSaved(await update(idRef.current, patch))
    },
    [record, create, update, onSaved],
  )
}
