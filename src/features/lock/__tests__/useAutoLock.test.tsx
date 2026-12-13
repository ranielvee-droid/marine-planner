import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { decideAutoLock, useAutoLock, type AutoLockSettings } from '../useAutoLock'

const ON: AutoLockSettings = { appLock: true, meLock: true, autoLockMinutes: 5 }
const T0 = '2026-12-13T08:00:00.000Z'
const plus = (minutes: number): string => new Date(Date.parse(T0) + minutes * 60_000).toISOString()

describe('decideAutoLock', () => {
  it('locks the protected scopes once the delay has passed', () => {
    expect(decideAutoLock(T0, plus(5), ON, true)).toEqual(['app', 'me'])
    expect(decideAutoLock(T0, plus(4.9), ON, true)).toEqual([])
  })

  it('locks at once with "immediately" (0 minutes)', () => {
    expect(decideAutoLock(T0, plus(0.01), { ...ON, autoLockMinutes: 0 }, true)).toEqual(['app', 'me'])
  })

  it('never locks without a PIN, without a lock on, or without a recorded hide time', () => {
    expect(decideAutoLock(T0, plus(60), ON, false)).toEqual([])
    expect(decideAutoLock(T0, plus(60), { appLock: false, meLock: false, autoLockMinutes: 0 }, true)).toEqual([])
    expect(decideAutoLock(null, plus(60), ON, true)).toEqual([])
  })

  it('locks only the Me section when only the Me lock is on', () => {
    expect(decideAutoLock(T0, plus(10), { appLock: false, meLock: true, autoLockMinutes: 5 }, true)).toEqual(['me'])
  })
})

describe('useAutoLock', () => {
  let visibility: DocumentVisibilityState = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  const flip = (next: DocumentVisibilityState): void => {
    visibility = next
    document.dispatchEvent(new Event('visibilitychange'))
  }
  afterEach(() => {
    visibility = 'visible'
  })

  it('locks after returning from the background past the delay', async () => {
    let now = T0
    const lockAll = vi.fn()
    renderHook(() => useAutoLock(ON, { hasPin: async () => true, lockAll, now: () => now }))
    flip('hidden')
    now = plus(6)
    flip('visible')
    await waitFor(() => expect(lockAll).toHaveBeenCalledWith(['app', 'me']))
  })

  it('does not lock on a short trip to the background', async () => {
    let now = T0
    const lockAll = vi.fn()
    const hasPin = vi.fn(async () => true)
    renderHook(() => useAutoLock(ON, { hasPin, lockAll, now: () => now }))
    flip('hidden')
    now = plus(1)
    flip('visible')
    await waitFor(() => expect(hasPin).toHaveBeenCalled())
    expect(lockAll).not.toHaveBeenCalled()
  })

  it('reads the latest settings at resume time and stops listening when disabled', async () => {
    let now = T0
    const lockAll = vi.fn()
    const { rerender } = renderHook(({ security, enabled }) => useAutoLock(security, { enabled, hasPin: async () => true, lockAll, now: () => now }), {
      initialProps: { security: { ...ON, appLock: false, meLock: false }, enabled: true },
    })
    flip('hidden')
    rerender({ security: { ...ON, meLock: false }, enabled: true })
    now = plus(10)
    flip('visible')
    await waitFor(() => expect(lockAll).toHaveBeenCalledWith(['app']))

    lockAll.mockClear()
    rerender({ security: ON, enabled: false })
    flip('hidden')
    now = plus(30)
    flip('visible')
    await Promise.resolve()
    expect(lockAll).not.toHaveBeenCalled()
  })
})
