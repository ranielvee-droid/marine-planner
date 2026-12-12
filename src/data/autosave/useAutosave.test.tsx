import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAutosave } from './useAutosave'

type Props = { value: string; save: (v: string) => Promise<void> }

function setup(initial: string, save: (v: string) => Promise<void>, delay = 400) {
  return renderHook((props: Props) => useAutosave({ value: props.value, save: props.save, delay }), {
    initialProps: { value: initial, save },
  })
}

/** Lets pending promise callbacks run under fake timers. */
async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

function deferred() {
  let resolve!: () => void
  let reject!: (e: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useAutosave', () => {
  it('starts idle and never saves the initial or an unchanged value', async () => {
    const save = vi.fn(async () => undefined)
    const { result, rerender } = setup('a', save)
    expect(result.current.status).toBe('idle')
    rerender({ value: 'a', save })
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(save).not.toHaveBeenCalled()
  })

  it('debounces and coalesces rapid edits into one save of the latest value', async () => {
    const save = vi.fn(async () => undefined)
    const { result, rerender } = setup('a', save)
    rerender({ value: 'ab', save })
    await act(async () => {
      vi.advanceTimersByTime(300)
    })
    rerender({ value: 'abc', save })
    await act(async () => {
      vi.advanceTimersByTime(399)
    })
    expect(save).not.toHaveBeenCalled()
    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    await settle()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('abc')
    expect(result.current.status).toBe('saved')
  })

  it('does not save when an edit is reverted before the delay', async () => {
    const save = vi.fn(async () => undefined)
    const { rerender } = setup('a', save)
    rerender({ value: 'b', save })
    rerender({ value: 'a', save })
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(save).not.toHaveBeenCalled()
  })

  it('flush saves immediately', async () => {
    const save = vi.fn(async () => undefined)
    const { result, rerender } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      await result.current.flush()
    })
    expect(save).toHaveBeenCalledWith('b')
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('flushes on unmount', async () => {
    const save = vi.fn(async () => undefined)
    const { rerender, unmount } = setup('a', save)
    rerender({ value: 'b', save })
    unmount()
    await settle()
    expect(save).toHaveBeenCalledWith('b')
  })

  it('flushes when the page is hidden or unloaded', async () => {
    const save = vi.fn(async () => undefined)
    const { rerender } = setup('a', save)
    rerender({ value: 'b', save })
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await settle()
    expect(save).toHaveBeenLastCalledWith('b')
    visibility.mockRestore()

    rerender({ value: 'c', save })
    await act(async () => {
      window.dispatchEvent(new Event('pagehide'))
    })
    await settle()
    expect(save).toHaveBeenLastCalledWith('c')
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('ignores visibilitychange while still visible', async () => {
    const save = vi.fn(async () => undefined)
    const { rerender } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(save).not.toHaveBeenCalled()
  })

  it('reports an error and saves the pending value again on retry', async () => {
    const save = vi.fn<(v: string) => Promise<void>>().mockRejectedValueOnce(new Error('locked')).mockResolvedValue(undefined)
    const { result, rerender } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      await result.current.flush()
    })
    expect(result.current.status).toBe('error')
    expect((result.current.error as Error).message).toBe('locked')
    await act(async () => {
      await result.current.retry()
    })
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith('b')
    expect(result.current.status).toBe('saved')
    expect(result.current.error).toBeUndefined()
  })

  it('keeps the latest value while a save is in flight and saves it afterwards', async () => {
    const first = deferred()
    const save = vi.fn<(v: string) => Promise<void>>().mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
    const { result, rerender } = setup('a', save)
    rerender({ value: 'b', save })
    await act(async () => {
      vi.advanceTimersByTime(400)
    })
    expect(result.current.status).toBe('saving')
    rerender({ value: 'c', save })
    rerender({ value: 'd', save })
    await act(async () => {
      vi.advanceTimersByTime(400)
    })
    expect(save).toHaveBeenCalledTimes(1)
    await act(async () => {
      first.resolve()
      await first.promise
    })
    await settle()
    await settle()
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith('d')
    expect(result.current.status).toBe('saved')
  })

  it('treats structurally equal objects as unchanged', async () => {
    const save = vi.fn(async () => undefined)
    const { rerender } = renderHook((props: { value: { a: number } }) => useAutosave({ value: props.value, save }), {
      initialProps: { value: { a: 1 } },
    })
    rerender({ value: { a: 1 } })
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(save).not.toHaveBeenCalled()
    rerender({ value: { a: 2 } })
    await act(async () => {
      vi.advanceTimersByTime(400)
    })
    await settle()
    expect(save).toHaveBeenCalledWith({ a: 2 })
  })

  it('uses a custom equals', async () => {
    const save = vi.fn(async () => undefined)
    const { rerender } = renderHook(
      (props: { value: string }) => useAutosave({ value: props.value, save, equals: (x, y) => x.trim() === y.trim() }),
      { initialProps: { value: 'a' } },
    )
    rerender({ value: 'a  ' })
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(save).not.toHaveBeenCalled()
  })
})
