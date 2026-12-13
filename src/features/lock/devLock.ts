import type { LockScope } from '@/data/security'

/**
 * Screenshot / preview hook: `?lock=app` (or `?lock=me`, `?lock=app,me`) starts the app with those
 * scopes locked, so the lock screen can be captured without driving the UI.
 *
 * Honoured in dev builds, and in any build only together with the shell's demo mode (`?seed=demo`),
 * which is how `scripts/screenshots.mjs` drives `vite preview`. It can only ADD a lock, never remove
 * one, so it cannot be used to get past the lock. The Android app never receives a query string.
 */
export function devLockScopes(search: string, isDev: boolean): LockScope[] {
  let params: URLSearchParams
  try {
    params = new URLSearchParams(search)
  } catch {
    return []
  }
  const raw = params.get('lock')
  if (!raw) return []
  if (!isDev && params.get('seed') !== 'demo') return []
  const scopes = new Set<LockScope>()
  for (const part of raw.split(',')) {
    const value = part.trim()
    if (value === 'app' || value === 'me') scopes.add(value)
  }
  return [...scopes]
}
