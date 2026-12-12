/**
 * Debounced autosave for one value (docs/architecture.md §7).
 *
 *   const { status, flush, retry } = useAutosave({ value: name, save: (v) => updatePerson(db, id, { fullName: v }) })
 *   <input value={name} onChange={…} onBlur={flush} />
 *
 * - Saves `delay` ms after the last change (rapid edits coalesce into one save).
 * - Never saves a value equal to the last saved one (the initial value counts as saved).
 * - Flushes on unmount, on `visibilitychange` (hidden) and on `pagehide`; call `flush` on blur.
 * - While a save is in flight, newer edits wait and are saved afterwards (latest value wins).
 * - A failed save keeps its value pending: status `error`; `retry()` tries again.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface UseAutosaveOptions<T> {
  value: T
  save: (value: T) => Promise<void> | void
  /** Debounce in ms (default 400). */
  delay?: number
  /** Equality used to skip unchanged values (default: `Object.is`, then JSON equality for objects). */
  equals?: (a: T, b: T) => boolean
}

export interface AutosaveState {
  status: AutosaveStatus
  error?: unknown
  /** Saves the pending value now (waits for a save in flight first). */
  flush: () => Promise<void>
  /** Retries after an error (same as `flush`). */
  retry: () => Promise<void>
}

export const DEFAULT_AUTOSAVE_DELAY = 400

export function defaultEquals<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

export function useAutosave<T>({ value, save, delay = DEFAULT_AUTOSAVE_DELAY, equals = defaultEquals }: UseAutosaveOptions<T>): AutosaveState {
  const [status, setStatus] = useState<AutosaveStatus>('idle')
  const [error, setError] = useState<unknown>(undefined)

  const saveRef = useRef(save)
  const equalsRef = useRef(equals)
  const delayRef = useRef(delay)
  const savedRef = useRef<T>(value)
  const pendingRef = useRef<{ value: T } | null>(null)
  const inFlightRef = useRef<Promise<void> | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    saveRef.current = save
    equalsRef.current = equals
    delayRef.current = delay
  }, [save, equals, delay])

  const clearTimer = (): void => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const flush = useCallback(async (): Promise<void> => {
    clearTimer()
    const hadPending = pendingRef.current !== null
    while (inFlightRef.current) {
      await inFlightRef.current
      // Only continue when there was something to save when flush was called.
      if (!hadPending) return
    }
    const pending = pendingRef.current
    if (!pending) return
    pendingRef.current = null
    if (equalsRef.current(pending.value, savedRef.current)) return
    const target = pending.value
    if (mountedRef.current) setStatus('saving')
    const run = (async () => {
      try {
        await saveRef.current(target)
        savedRef.current = target
        if (mountedRef.current) {
          setError(undefined)
          setStatus('saved')
        }
      } catch (err) {
        // Keep the failed value unless a newer edit has replaced it.
        if (!pendingRef.current) pendingRef.current = { value: target }
        if (mountedRef.current) {
          setError(err)
          setStatus('error')
        }
      }
    })()
    inFlightRef.current = run
    try {
      await run
    } finally {
      if (inFlightRef.current === run) inFlightRef.current = null
    }
  }, [])

  // Schedule a save whenever the value changes.
  useEffect(() => {
    const pending = pendingRef.current
    if (pending && equalsRef.current(pending.value, value)) return
    if (!pending && !inFlightRef.current && equalsRef.current(value, savedRef.current)) return
    if (equalsRef.current(value, savedRef.current) && !inFlightRef.current) {
      // Edited and changed back before the save ran (or after a failed save): nothing is
      // unsaved any more, so an earlier error no longer applies.
      pendingRef.current = null
      clearTimer()
      setError(undefined)
      setStatus((prev) => (prev === 'error' ? 'saved' : prev))
      return
    }
    pendingRef.current = { value }
    clearTimer()
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      void flush()
    }, delayRef.current)
  }, [value, flush])

  // Flush when the page is hidden or unloaded, and on unmount.
  useEffect(() => {
    mountedRef.current = true
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const onPageHide = (): void => {
      void flush()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      mountedRef.current = false
      void flush()
    }
  }, [flush])

  return { status, error, flush, retry: flush }
}
