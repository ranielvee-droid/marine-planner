import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SaveScheduler } from './saveScheduler'

describe('SaveScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('coalesces writes within the debounce window', async () => {
    const save = vi.fn(async () => undefined)
    const s = new SaveScheduler({ save, debounceMs: 300, bindLifecycle: false })
    s.schedule()
    await vi.advanceTimersByTimeAsync(200)
    s.schedule()
    await vi.advanceTimersByTimeAsync(200)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(save).toHaveBeenCalledTimes(1)
    expect(s.pending).toBe(false)
    s.dispose()
  })

  it('flush() saves immediately and waits for the save to finish', async () => {
    let resolveSave: (() => void) | null = null
    const save = vi.fn(() => new Promise<void>((r) => { resolveSave = r }))
    const s = new SaveScheduler({ save, debounceMs: 300, bindLifecycle: false })
    s.schedule()
    const flushed = s.flush()
    expect(save).toHaveBeenCalledTimes(1)
    let done = false
    void flushed.then(() => { done = true })
    await Promise.resolve()
    expect(done).toBe(false)
    resolveSave?.()
    await flushed
    expect(done).toBe(true)
    s.dispose()
  })

  it('defers while canSave() is false and reports save errors without throwing', async () => {
    let allowed = false
    const onError = vi.fn()
    const save = vi.fn(async () => { throw new Error('disk full') })
    const s = new SaveScheduler({ save, debounceMs: 10, canSave: () => allowed, onError, bindLifecycle: false })
    s.schedule()
    await vi.advanceTimersByTimeAsync(50)
    expect(save).not.toHaveBeenCalled()
    expect(s.pending).toBe(true)
    allowed = true
    await s.flush()
    expect(save).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith(expect.any(Error))
    s.dispose()
  })

  it('flushes when the page is hidden', async () => {
    const save = vi.fn(async () => undefined)
    const s = new SaveScheduler({ save, debounceMs: 1000 })
    s.schedule()
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
    expect(save).toHaveBeenCalledTimes(1)
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    s.dispose()
    s.schedule()
    await vi.advanceTimersByTimeAsync(2000)
    expect(save).toHaveBeenCalledTimes(1) // disposed: no more saves
  })
})
