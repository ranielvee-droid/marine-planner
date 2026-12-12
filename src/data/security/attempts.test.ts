import { describe, expect, it } from 'vitest'

import { DEFAULT_COOLDOWN_MS, DEFAULT_MAX_ATTEMPTS, createAttemptGuard } from './attempts'

function clock(start = 0) {
  let t = start
  return { now: () => t, advance: (ms: number) => (t += ms) }
}

describe('createAttemptGuard', () => {
  it('allows attempts until the limit, then locks for the cool-down', () => {
    const c = clock()
    const guard = createAttemptGuard({ maxAttempts: 5, cooldownMs: 30_000, now: c.now })
    expect(guard.canTry()).toBe(true)
    for (let i = 0; i < 4; i++) {
      const state = guard.recordFailure()
      expect(state.locked).toBe(false)
      expect(state.attemptsLeft).toBe(4 - i)
      expect(guard.canTry()).toBe(true)
    }
    const locked = guard.recordFailure()
    expect(locked.locked).toBe(true)
    expect(locked.attemptsLeft).toBe(0)
    expect(locked.remainingMs).toBe(30_000)
    expect(guard.canTry()).toBe(false)
    expect(guard.remainingMs()).toBe(30_000)
  })

  it('counts down and reopens exactly when the cool-down ends, with failures cleared', () => {
    const c = clock(1_000)
    const guard = createAttemptGuard({ maxAttempts: 2, cooldownMs: 30_000, now: c.now })
    guard.recordFailure()
    guard.recordFailure()
    c.advance(29_999)
    expect(guard.canTry()).toBe(false)
    expect(guard.remainingMs()).toBe(1)
    c.advance(1)
    expect(guard.canTry()).toBe(true)
    expect(guard.remainingMs()).toBe(0)
    expect(guard.state()).toMatchObject({ failures: 0, attemptsLeft: 2, locked: false })
  })

  it('does not extend the cool-down for failures recorded while locked', () => {
    const c = clock()
    const guard = createAttemptGuard({ maxAttempts: 1, cooldownMs: 10_000, now: c.now })
    guard.recordFailure()
    c.advance(5_000)
    const state = guard.recordFailure()
    expect(state.remainingMs).toBe(5_000)
    expect(guard.remainingMs()).toBe(5_000)
  })

  it('reset clears failures and any lock', () => {
    const c = clock()
    const guard = createAttemptGuard({ maxAttempts: 2, cooldownMs: 30_000, now: c.now })
    guard.recordFailure()
    guard.recordFailure()
    expect(guard.canTry()).toBe(false)
    guard.reset()
    expect(guard.canTry()).toBe(true)
    expect(guard.remainingMs()).toBe(0)
    expect(guard.state().failures).toBe(0)
  })

  it('uses the documented defaults and coerces nonsense options', () => {
    const c = clock()
    const guard = createAttemptGuard({ now: c.now })
    for (let i = 0; i < DEFAULT_MAX_ATTEMPTS - 1; i++) guard.recordFailure()
    expect(guard.canTry()).toBe(true)
    guard.recordFailure()
    expect(guard.remainingMs()).toBe(DEFAULT_COOLDOWN_MS)

    const tiny = createAttemptGuard({ maxAttempts: 0, cooldownMs: -5, now: c.now })
    tiny.recordFailure()
    // maxAttempts floors at 1 and a negative cool-down means no lock at all.
    expect(tiny.canTry()).toBe(true)
  })

  it('works with the real clock by default', () => {
    const guard = createAttemptGuard({ maxAttempts: 1, cooldownMs: 60_000 })
    guard.recordFailure()
    expect(guard.canTry()).toBe(false)
    expect(guard.remainingMs()).toBeGreaterThan(59_000)
  })
})

describe('createAttemptGuard (adversarial)', () => {
  it('a clock that jumps backwards never stretches the cool-down beyond its length', () => {
    let t = 1_000_000
    const guard = createAttemptGuard({ now: () => t })
    for (let i = 0; i < 5; i++) guard.recordFailure()
    expect(guard.canTry()).toBe(false)
    t -= 3_600_000 // device clock set back one hour
    expect(guard.remainingMs()).toBeLessThanOrEqual(30_000)
    t += 30_000
    expect(guard.canTry()).toBe(true)
  })

  it('a clock that jumps forward ends the cool-down (no lockout)', () => {
    let t = 0
    const guard = createAttemptGuard({ now: () => t })
    for (let i = 0; i < 5; i++) guard.recordFailure()
    t += 86_400_000
    expect(guard.canTry()).toBe(true)
    expect(guard.state()).toMatchObject({ failures: 0, attemptsLeft: 5, locked: false })
  })

  it('locks again after a further full set of failures once the cool-down ended', () => {
    let t = 0
    const guard = createAttemptGuard({ now: () => t })
    for (let i = 0; i < 5; i++) guard.recordFailure()
    t = 30_000
    for (let i = 0; i < 4; i++) expect(guard.recordFailure().locked).toBe(false)
    expect(guard.recordFailure()).toMatchObject({ locked: true, remainingMs: 30_000, attemptsLeft: 0 })
  })

  it('a zero cool-down never blocks', () => {
    const guard = createAttemptGuard({ cooldownMs: 0, now: () => 5 })
    for (let i = 0; i < 10; i++) guard.recordFailure()
    expect(guard.canTry()).toBe(true)
  })

  it('two guards are independent', () => {
    const a = createAttemptGuard({ now: () => 0 })
    const b = createAttemptGuard({ now: () => 0 })
    for (let i = 0; i < 5; i++) a.recordFailure()
    expect(a.canTry()).toBe(false)
    expect(b.canTry()).toBe(true)
  })
})
