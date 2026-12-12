import type { LockScope } from './lockStore'

/** The subset of the `security` setting these rules need; structurally compatible with domain/settings.ts. */
export interface AutoLockSecuritySettings {
  appLock: boolean
  meLock: boolean
}

const MS_PER_MINUTE = 60_000

function parseIso(iso: string | null | undefined): number | null {
  if (!iso) return null
  const ms = new Date(iso).getTime()
  return Number.isNaN(ms) ? null : ms
}

/**
 * Decides whether the app must re-lock when it returns from the background.
 *
 * - No recorded hide time (the app was never backgrounded): do not lock.
 * - `autoLockMinutes` 0, negative or not a number: lock as soon as the app was hidden.
 * - Unparseable timestamps or a clock that went backwards: lock (fail safe).
 * - Otherwise lock once at least `autoLockMinutes` have elapsed.
 */
export function shouldLockAfterBackground(
  hiddenAtIso: string | null | undefined,
  nowIso: string,
  autoLockMinutes: number,
): boolean {
  if (hiddenAtIso === null || hiddenAtIso === undefined || hiddenAtIso === '') return false
  const hiddenAt = parseIso(hiddenAtIso)
  const now = parseIso(nowIso)
  if (hiddenAt === null || now === null) return true

  const minutes = Number.isFinite(autoLockMinutes) ? Math.max(0, autoLockMinutes) : 0
  if (minutes === 0) return true

  const elapsed = now - hiddenAt
  if (elapsed < 0) return true
  return elapsed >= minutes * MS_PER_MINUTE
}

/** Which scopes the settings ask to protect: `appLock` → 'app', `meLock` → 'me'. */
export function computeScopesToLock(settings: AutoLockSecuritySettings): LockScope[] {
  const scopes: LockScope[] = []
  if (settings.appLock) scopes.push('app')
  if (settings.meLock) scopes.push('me')
  return scopes
}
