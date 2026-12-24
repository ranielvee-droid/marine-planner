/** The clock of the module: stepwise under reduced motion, stops at the end and when the app is hidden, never loops. */
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { usePlayer } from '../scene/usePlayer'

const motion = vi.hoisted(() => ({ reduced: true }))
vi.mock('@/design/motion', async (original) => ({ ...(await original<object>()), useReducedMotion: () => motion.reduced }))

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('usePlayer', () => {
  it('does nothing until it is started, and one step a second under reduced motion', () => {
    motion.reduced = true
    const { result } = renderHook(() => usePlayer({ end: 3, rate: 1, step: 1 }))
    pass(5000)
    expect(result.current).toMatchObject({ at: 0, playing: false, ended: false })
    act(() => result.current.play())
    pass(900)
    expect(result.current.at).toBe(0)
    pass(200)
    expect(result.current.at).toBe(1)
    pass(5000)
    expect(result.current).toMatchObject({ at: 3, playing: false, ended: true })
    act(() => result.current.play())
    expect(result.current).toMatchObject({ at: 0, playing: true })
  })

  it('runs smoothly else, stays where it is sought, and ends without starting again', () => {
    motion.reduced = false
    const { result } = renderHook(() => usePlayer({ end: 2, rate: 1, step: 1 }))
    act(() => result.current.play())
    pass(1000)
    expect(result.current.at).toBeGreaterThan(0.8)
    expect(result.current.at).toBeLessThan(1.1)
    act(() => result.current.seek(0.5))
    pass(1000)
    expect(result.current).toMatchObject({ at: 0.5, playing: false })
    act(() => result.current.play())
    pass(4000)
    expect(result.current).toMatchObject({ at: 2, playing: false, ended: true })
  })

  it('stops when the app goes to the background', () => {
    motion.reduced = false
    const { result } = renderHook(() => usePlayer({ end: 10, rate: 1, step: 1 }))
    act(() => result.current.play())
    pass(500)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    const { at } = result.current
    pass(2000)
    expect(result.current).toMatchObject({ at, playing: false })
  })
})
