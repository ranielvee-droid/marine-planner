import { create } from 'zustand'

/** `app` covers the whole app; `me` covers the Me section only. */
export type LockScope = 'app' | 'me'

export const LOCK_SCOPES: readonly LockScope[] = ['app', 'me']

export type LockedMap = Record<LockScope, boolean>

export interface LockState {
  locked: LockedMap
  lock(scope: LockScope): void
  unlock(scope: LockScope): void
  lockAll(scopes: readonly LockScope[]): void
  unlockAll(): void
  isLocked(scope: LockScope): boolean
}

const UNLOCKED: LockedMap = { app: false, me: false }

/**
 * React hook and store in one. Components: `useLockStore(selectLocked('app'))`.
 * Non-React code (boot, app-state listeners): `lockStore.getState().lock('app')`.
 * Updates that change nothing return the same state so subscribers are not notified.
 */
export const useLockStore = create<LockState>()((set, get) => ({
  locked: { ...UNLOCKED },

  lock: (scope) => set((state) => (state.locked[scope] ? state : { locked: { ...state.locked, [scope]: true } })),

  unlock: (scope) => set((state) => (state.locked[scope] ? { locked: { ...state.locked, [scope]: false } } : state)),

  lockAll: (scopes) =>
    set((state) => {
      const next: LockedMap = { ...state.locked }
      let changed = false
      for (const scope of scopes) {
        if (!next[scope]) {
          next[scope] = true
          changed = true
        }
      }
      return changed ? { locked: next } : state
    }),

  unlockAll: () => set((state) => (state.locked.app || state.locked.me ? { locked: { ...UNLOCKED } } : state)),

  isLocked: (scope) => get().locked[scope],
}))

export const lockStore = useLockStore

export const selectLocked =
  (scope: LockScope) =>
  (state: LockState): boolean =>
    state.locked[scope]

export const selectAnyLocked = (state: LockState): boolean => state.locked.app || state.locked.me

/** Test helper: back to the initial, fully unlocked state. */
export function resetLockStore(): void {
  useLockStore.setState({ locked: { ...UNLOCKED } })
}
