import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LOCK_SCOPES, lockStore, resetLockStore, selectAnyLocked, selectLocked, useLockStore } from './lockStore'

beforeEach(() => {
  resetLockStore()
})

describe('lockStore transitions', () => {
  it('starts unlocked for every scope', () => {
    for (const scope of LOCK_SCOPES) expect(lockStore.getState().isLocked(scope)).toBe(false)
    expect(selectAnyLocked(lockStore.getState())).toBe(false)
  })

  it('locks and unlocks scopes independently', () => {
    lockStore.getState().lock('app')
    expect(lockStore.getState().isLocked('app')).toBe(true)
    expect(lockStore.getState().isLocked('me')).toBe(false)

    lockStore.getState().lock('me')
    lockStore.getState().unlock('app')
    expect(lockStore.getState().locked).toEqual({ app: false, me: true })
  })

  it('lockAll locks the listed scopes and leaves the rest alone', () => {
    lockStore.getState().lockAll(['me'])
    expect(lockStore.getState().locked).toEqual({ app: false, me: true })
    lockStore.getState().lockAll(['app', 'me'])
    expect(lockStore.getState().locked).toEqual({ app: true, me: true })
    lockStore.getState().unlockAll()
    expect(lockStore.getState().locked).toEqual({ app: false, me: false })
  })

  it('does not notify subscribers for no-op updates', () => {
    const listener = vi.fn()
    const unsubscribe = lockStore.subscribe(listener)
    lockStore.getState().unlock('app')
    lockStore.getState().lockAll([])
    lockStore.getState().unlockAll()
    expect(listener).not.toHaveBeenCalled()
    lockStore.getState().lock('app')
    expect(listener).toHaveBeenCalledTimes(1)
    lockStore.getState().lock('app')
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it('drives React components through selectors', () => {
    const { result } = renderHook(() => useLockStore(selectLocked('app')))
    expect(result.current).toBe(false)
    act(() => lockStore.getState().lock('app'))
    expect(result.current).toBe(true)
    act(() => lockStore.getState().unlock('app'))
    expect(result.current).toBe(false)
  })
})

describe('lockStore (adversarial)', () => {
  it('lockAll with an empty list or duplicates does not notify subscribers needlessly', () => {
    const listener = vi.fn()
    const unsubscribe = lockStore.subscribe(listener)
    lockStore.getState().lockAll([])
    expect(listener).not.toHaveBeenCalled()
    lockStore.getState().lockAll(['me', 'me'])
    expect(listener).toHaveBeenCalledTimes(1)
    lockStore.getState().lockAll(['me'])
    lockStore.getState().unlock('app')
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it('never mutates a previous state snapshot', () => {
    const before = lockStore.getState().locked
    lockStore.getState().lock('app')
    expect(before).toEqual({ app: false, me: false })
    const locked = lockStore.getState().locked
    lockStore.getState().unlockAll()
    expect(locked).toEqual({ app: true, me: false })
  })

  it('unlocking app does not unlock me', () => {
    lockStore.getState().lockAll(['app', 'me'])
    lockStore.getState().unlock('app')
    expect(lockStore.getState().locked).toEqual({ app: false, me: true })
  })
})
