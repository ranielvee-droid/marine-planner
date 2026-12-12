/**
 * FIFO lock that serialises every top-level operation on one database connection.
 *
 * Both implementations sit on a single SQLite connection, so a statement issued while another
 * caller's transaction is open would silently become part of that transaction (and be rolled
 * back with it). With this lock, a `transaction()` holds the connection until it commits or
 * rolls back; other `run`/`query`/`exec`/`transaction` calls wait their turn instead of failing
 * or joining it. Statements issued through the `tx` handle bypass the lock.
 *
 * A call made through the database (not `tx`) from inside a transaction callback can never
 * get the lock. Such a call fails after `timeoutMs` with a `DatabaseError` that says so, instead
 * of hanging forever.
 */
import { DatabaseError } from '@/domain/errors'

export const DEFAULT_LOCK_TIMEOUT_MS = 10_000

export class OperationLock {
  private tail: Promise<void> = Promise.resolve()
  private outstanding = 0
  private readonly timeoutMs: number

  constructor(timeoutMs: number = DEFAULT_LOCK_TIMEOUT_MS) {
    this.timeoutMs = timeoutMs
  }

  /** True while an operation holds the lock or waits for it. */
  get busy(): boolean {
    return this.outstanding > 0
  }

  /** Runs `fn` once every earlier operation has finished. */
  async run<T>(fn: () => Promise<T>, label: string): Promise<T> {
    const previous = this.tail
    const mustWait = this.outstanding > 0
    let release!: () => void
    const done = new Promise<void>((resolve) => {
      release = resolve
    })
    // Later callers wait for both the previous holder and this one, even if this one times out.
    this.tail = previous.then(() => done)
    this.outstanding++
    try {
      if (mustWait) await this.waitFor(previous, label)
      return await fn()
    } finally {
      this.outstanding--
      release()
    }
  }

  private waitFor(previous: Promise<void>, label: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new DatabaseError(
            `${label}: waited ${this.timeoutMs} ms for an open transaction to finish. If this call is made inside transaction(fn), use the tx argument instead of the database`,
            undefined,
            { timeoutMs: this.timeoutMs },
          ),
        )
      }, this.timeoutMs)
      void previous.then(() => {
        clearTimeout(timer)
        resolve()
      })
    })
  }
}
