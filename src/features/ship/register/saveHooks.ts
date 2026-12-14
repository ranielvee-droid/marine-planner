import { useCallback, useRef, useState } from 'react'

import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { AutosaveStatus } from '@/design/components'

/** Free text with a length limit: trimmed, empty means "cleared" (null). */
export function readOptionalText(max: number): (raw: string) => { ok: true; value: string | null } | { ok: false; error: string } {
  return (raw) => {
    const v = raw.trim()
    if (v.length > max) return { ok: false, error: 'tooLong' }
    return { ok: true, value: v === '' ? null : v }
  }
}

/**
 * Status of a one-shot save (a date picked, a pill chosen): the same indicator the text fields use.
 * `run` reports and buzzes on failure and returns whether it worked.
 */
export function useImmediateSave(source: string): { status: AutosaveStatus; run: (fn: () => Promise<void>) => Promise<boolean>; retry: () => void } {
  const [status, setStatus] = useState<AutosaveStatus>('idle')
  const last = useRef<(() => Promise<void>) | null>(null)
  const run = useCallback(
    async (fn: () => Promise<void>): Promise<boolean> => {
      last.current = fn
      setStatus('saving')
      try {
        await fn()
        setStatus('saved')
        return true
      } catch (err) {
        reportError(err, { source })
        void haptics.error()
        setStatus('error')
        return false
      }
    },
    [source],
  )
  const retry = useCallback(() => {
    if (last.current) void run(last.current)
  }, [run])
  return { status, run, retry }
}

