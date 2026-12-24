import { useCallback, type ReactNode } from 'react'

import { type LockScope, selectLocked, useLockStore } from '@/data/security'
import { LockScreen } from '@/features/lock/LockScreen'

function useUnlock(scope: LockScope): () => void {
  const unlock = useLockStore((state) => state.unlock)
  return useCallback(() => unlock(scope), [unlock, scope])
}

/**
 * Whole-app lock: while `app` is locked, the lock screen covers everything (above dialogs and
 * toasts) and the app underneath is inert, so it keeps its state but cannot be reached.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const locked = useLockStore(selectLocked('app'))
  const onUnlocked = useUnlock('app')
  return (
    <>
      <div className="contents" inert={locked}>
        {children}
      </div>
      {locked ? (
        <div data-testid="lock-gate" className="fixed inset-0 z-60 overflow-y-auto ground-hero pt-safe pb-safe px-safe">
          <LockScreen scope="app" onUnlocked={onUnlocked} />
        </div>
      ) : null}
    </>
  )
}

/** The Me section's own lock: replaces the Me screens (not the shell) while `me` is locked. */
export function MeGate({ children }: { children: ReactNode }) {
  const locked = useLockStore(selectLocked('me'))
  const onUnlocked = useUnlock('me')
  if (locked) return <LockScreen scope="me" onUnlocked={onUnlocked} />
  return <>{children}</>
}
