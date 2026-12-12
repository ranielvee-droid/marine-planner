import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DatabaseError } from '@/domain/errors'
import { OperationLock } from './opLock'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

describe('OperationLock', () => {
  it('runs immediately when free and leaves no timer behind', async () => {
    const lock = new OperationLock(1000)
    await expect(lock.run(async () => 5, 'x')).resolves.toBe(5)
    expect(vi.getTimerCount()).toBe(0)
    expect(lock.busy).toBe(false)
  })

  it('runs callers in FIFO order and clears the wait timers', async () => {
    const lock = new OperationLock(1000)
    const gate = deferred()
    const order: number[] = []
    const a = lock.run(async () => {
      await gate.promise
      order.push(1)
    }, 'a')
    const b = lock.run(async () => {
      order.push(2)
    }, 'b')
    const c = lock.run(async () => {
      order.push(3)
    }, 'c')
    expect(lock.busy).toBe(true)
    gate.resolve()
    await Promise.all([a, b, c])
    expect(order).toEqual([1, 2, 3])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a timed-out waiter fails clearly and does not let later callers jump the queue', async () => {
    const lock = new OperationLock(50)
    const gate = deferred()
    const order: string[] = []
    const holder = lock.run(async () => {
      await gate.promise
      order.push('holder')
    }, 'holder')
    const waiter = lock.run(async () => {
      order.push('never')
    }, 'query()')
    const waiterResult = expect(waiter).rejects.toBeInstanceOf(DatabaseError)
    await vi.advanceTimersByTimeAsync(50)
    await waiterResult
    const later = lock.run(async () => {
      order.push('later')
    }, 'later')
    await vi.advanceTimersByTimeAsync(10)
    expect(order).toEqual([])
    gate.resolve()
    await holder
    await later
    expect(order).toEqual(['holder', 'later'])
  })

  it('releases the lock when the operation throws', async () => {
    const lock = new OperationLock(1000)
    await expect(lock.run(async () => Promise.reject(new Error('boom')), 'x')).rejects.toThrow('boom')
    await expect(lock.run(async () => 'next', 'y')).resolves.toBe('next')
  })
})
