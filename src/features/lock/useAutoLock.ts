import { useEffect, useRef } from 'react'

import { reportWarning } from '@/data/platform/errorReporting'
import { computeScopesToLock, hasPin as defaultHasPin, type LockScope, lockStore, shouldLockAfterBackground } from '@/data/security'
import { nowIso } from '@/domain/ids'
import type { Settings } from '@/domain/settings'

export type AutoLockSettings = Pick<Settings['security'], 'appLock' | 'meLock' | 'autoLockMinutes'>

/**
 * Pure decision: the scopes to lock on return to the foreground. None without a PIN (nothing could
 * unlock them), none when no lock is on, none before `autoLockMinutes` have passed.
 */
export function decideAutoLock(hiddenAtIso: string | null, now: string, security: AutoLockSettings, pinExists: boolean): LockScope[] {
  if (!pinExists) return []
  const scopes = computeScopesToLock(security)
  if (scopes.length === 0) return []
  return shouldLockAfterBackground(hiddenAtIso, now, security.autoLockMinutes) ? scopes : []
}

export interface UseAutoLockOptions {
  /** Default true. Pass false to pause the listener (the shell already listens: docs/integration-notes/lock.md). */
  enabled?: boolean
  hasPin?: () => Promise<boolean>
  lockAll?: (scopes: LockScope[]) => void
  now?: () => string
}

/**
 * Locks the protected scopes when the page comes back after `autoLockMinutes` hidden
 * (document `visibilitychange`).
 *
 * The shell already does this for the whole app in `startBackgroundServices` (src/app/boot.ts):
 * Capacitor `App.appStateChange` fires on Android and, on the web, from the same
 * `visibilitychange` event. Mounting this hook as well would only repeat an idempotent lock, so the
 * shell does not need it; it exists for hosts without the shell's listener (tests, previews,
 * an embedded screen) and shares the decision with the shell through `decideAutoLock`.
 */
export function useAutoLock(security: AutoLockSettings, options: UseAutoLockOptions = {}): void {
  const { enabled = true } = options
  const latest = useRef({ security, options })
  useEffect(() => {
    latest.current = { security, options }
  })

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return
    let hiddenAt: string | null = null
    const onChange = (): void => {
      const { security: current, options: opts } = latest.current
      const now = opts.now ?? nowIso
      if (document.visibilityState === 'hidden') {
        hiddenAt = now()
        return
      }
      const since = hiddenAt
      hiddenAt = null
      if (since === null || computeScopesToLock(current).length === 0) return
      const check = opts.hasPin ?? defaultHasPin
      const lockAll = opts.lockAll ?? ((scopes: LockScope[]) => lockStore.getState().lockAll(scopes))
      check().then(
        (pinExists) => {
          const scopes = decideAutoLock(since, now(), current, pinExists)
          if (scopes.length > 0) lockAll(scopes)
        },
        (err: unknown) => reportWarning(err, { source: 'lock.autoLock' }),
      )
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [enabled])
}
