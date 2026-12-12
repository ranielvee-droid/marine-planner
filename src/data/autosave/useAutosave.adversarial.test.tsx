import { StrictMode, createElement, type ReactNode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAutosave } from './useAutosave'

type Props = { value: string; save: (v: string) => Promise<void> | void }

function setup(initial: string, save: Props['save'], options: { strict?: boolean } = {}) {
  return renderHook((props: Props) => useAutosave({ value: props.value, save: props.save }), {
    initialProps: { value: initial, save },
    wrapper: options.strict ? ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children) : undefined,
  })
}

async function settle(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve()
  })
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useAutosave adversarial', () => {
  it('399 ms is not enough, 400 ms is', async () => {
    const save = vi.fn(async () => undefined)
    const { rerender } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      vi.advanceTimersByTime(399)
    })
    expect(save).not.toHaveBeenCalled()
    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    await settle()
    expect(save).toHaveBeenCalledExactlyOnceWith('b')
  })

  it('a synchronous throw from save is reported as an error, not an unhandled exception', async () => {
    const save = vi.fn((): void => {
      throw new Error('sync boom')
    })
    const { result, rerender } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      await result.current.flush()
    })
    expect(result.current.status).toBe('error')
    expect((result.current.error as Error).message).toBe('sync boom')
  })

  it('after a failed save, reverting to the saved value clears the error without saving', async () => {
    let fail = true
    const save = vi.fn(async () => {
      if (fail) throw new Error('disk')
    })
    const { result, rerender } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      await result.current.flush()
    })
    expect(result.current.status).toBe('error')
    fail = false
    rerender({ value: 'a', save })
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    await settle()
    expect(save).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('saved')
    expect(result.current.error).toBeUndefined()
  })

  it('a failed save followed by a newer edit saves only the newer value', async () => {
    let fail = true
    const save = vi.fn(async (_v: string) => {
      if (fail) throw new Error('disk')
    })
    const { result, rerender } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      await result.current.flush()
    })
    fail = false
    rerender({ value: 'c', save })
    await act(async () => {
      await result.current.retry()
    })
    expect(save.mock.calls.map((c) => c[0])).toEqual(['b', 'c'])
    expect(result.current.status).toBe('saved')
  })

  it('two flushes at once save the value once', async () => {
    const gate = deferred()
    const save = vi.fn(async () => gate.promise)
    const { result, rerender } = setup('a', save)
    rerender({ value: 'b', save })
    let both: Promise<unknown> = Promise.resolve()
    await act(async () => {
      both = Promise.all([result.current.flush(), result.current.flush()])
      await Promise.resolve()
    })
    gate.resolve()
    await act(async () => {
      await both
    })
    expect(save).toHaveBeenCalledExactlyOnceWith('b')
  })

  it('unmounting while a save is in flight still saves the newest value afterwards', async () => {
    const gate = deferred()
    const save = vi.fn(async (v: string) => (v === 'b' ? gate.promise : undefined))
    const { result, rerender, unmount } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      void result.current.flush()
      await Promise.resolve()
    })
    rerender({ value: 'c', save })
    unmount()
    gate.resolve()
    await settle()
    expect(save.mock.calls.map((c) => c[0])).toEqual(['b', 'c'])
  })

  it('works under StrictMode double effects: no duplicate saves, no save of the initial value', async () => {
    const save = vi.fn(async () => undefined)
    const { rerender } = setup('a', save, { strict: true })
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(save).not.toHaveBeenCalled()
    rerender({ value: 'b', save })
    await act(async () => {
      vi.advanceTimersByTime(400)
    })
    await settle()
    expect(save).toHaveBeenCalledExactlyOnceWith('b')
  })

  it('removes its page listeners on unmount', async () => {
    const save = vi.fn(async () => undefined)
    const removeDoc = vi.spyOn(document, 'removeEventListener')
    const removeWin = vi.spyOn(window, 'removeEventListener')
    const { unmount } = setup('a', save)
    unmount()
    expect(removeDoc).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    expect(removeWin).toHaveBeenCalledWith('pagehide', expect.any(Function))
    removeDoc.mockRestore()
    removeWin.mockRestore()
    window.dispatchEvent(new Event('pagehide'))
    await settle()
    expect(save).not.toHaveBeenCalled()
  })
})
