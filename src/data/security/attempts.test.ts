import { describe, expect, it } from 'vitest'

import {
  ATTEMPTS_STORAGE_KEY,
  DEFAULT_COOLDOWN_MS,
  DEFAULT_COOLDOWN_STEPS_MS,
  DEFAULT_MAX_ATTEMPTS,
  type PersistedAttempts,
  createAttemptGuard,
  loadAttempts,
  parseAttempts,
  saveAttempts,
} from './attempts'
import type { KeyValueStore } from './pin'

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

  it('locks again after a further full set of failures once the cool-down ended, for longer', () => {
    let t = 0
    const guard = createAttemptGuard({ now: () => t })
    for (let i = 0; i < 5; i++) guard.recordFailure()
    t = 30_000
    for (let i = 0; i < 4; i++) expect(guard.recordFailure().locked).toBe(false)
    expect(guard.recordFailure()).toMatchObject({ locked: true, remainingMs: 60_000, attemptsLeft: 0 })
  })

  it('a clock set back during an escalated cool-down clamps to that step, not the first', () => {
    let t = 0
    const guard = createAttemptGuard({ now: () => t })
    for (let i = 0; i < 5; i++) guard.recordFailure()
    t = 30_000
    for (let i = 0; i < 5; i++) guard.recordFailure() // second lock: 1 min
    t -= 86_400_000
    expect(guard.remainingMs()).toBe(60_000)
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

describe('createAttemptGuard (escalation)', () => {
  it('escalates 30 s, 1 min, 5 min, 15 min, 1 h and then stays at 1 h', () => {
    let t = 0
    const guard = createAttemptGuard({ now: () => t })
    const seen: number[] = []
    for (let lock = 0; lock < 7; lock++) {
      for (let i = 0; i < DEFAULT_MAX_ATTEMPTS; i++) guard.recordFailure()
      const ms = guard.remainingMs()
      seen.push(ms)
      t += ms
    }
    expect(seen).toEqual([30_000, 60_000, 300_000, 900_000, 3_600_000, 3_600_000, 3_600_000])
    expect(DEFAULT_COOLDOWN_STEPS_MS).toEqual([30_000, 60_000, 300_000, 900_000, 3_600_000])
  })

  it('the right PIN (reset) drops the escalation back to 30 s', () => {
    let t = 0
    const guard = createAttemptGuard({ now: () => t })
    for (let i = 0; i < 5; i++) guard.recordFailure()
    t += 30_000
    for (let i = 0; i < 5; i++) guard.recordFailure()
    expect(guard.remainingMs()).toBe(60_000)
    t += 60_000
    guard.reset()
    for (let i = 0; i < 5; i++) guard.recordFailure()
    expect(guard.remainingMs()).toBe(30_000)
  })
})

describe('createAttemptGuard (persistence)', () => {
  function memoryStore(): KeyValueStore & { data: Map<string, string> } {
    const data = new Map<string, string>()
    return {
      data,
      get: async (key) => data.get(key) ?? null,
      set: async (key, value) => void data.set(key, value),
      remove: async (key) => void data.delete(key),
    }
  }

  it('reports every change so failures and lockedUntil can be persisted', () => {
    const t = 1_000
    const changes: PersistedAttempts[] = []
    const guard = createAttemptGuard({ now: () => t, onChange: (s) => changes.push(s) })
    guard.recordFailure()
    expect(changes.at(-1)).toEqual({ v: 1, failures: 1, lockedUntil: null, lockouts: 0 })
    for (let i = 0; i < 4; i++) guard.recordFailure()
    expect(changes.at(-1)).toEqual({ v: 1, failures: 5, lockedUntil: 31_000, lockouts: 1 })
    guard.reset()
    expect(changes.at(-1)).toEqual({ v: 1, failures: 0, lockedUntil: null, lockouts: 0 })
  })

  it('a restart keeps the count and the running cool-down (restart is no longer a reset)', async () => {
    let t = 5_000
    const store = memoryStore()
    const first = createAttemptGuard({ now: () => t, onChange: (s) => void saveAttempts(s, store) })
    for (let i = 0; i < 5; i++) first.recordFailure()
    await Promise.resolve()
    expect(store.data.has(ATTEMPTS_STORAGE_KEY)).toBe(true)

    // App killed and reopened 10 s later.
    t += 10_000
    const second = createAttemptGuard({ now: () => t, initial: await loadAttempts(store) })
    expect(second.canTry()).toBe(false)
    expect(second.remainingMs()).toBe(20_000)

    // Partial count survives as well.
    t += 20_000
    expect(second.canTry()).toBe(true)
    second.recordFailure()
    const third = createAttemptGuard({ now: () => t })
    third.restore({ v: 1, failures: 3, lockedUntil: null, lockouts: 1 })
    expect(third.state().attemptsLeft).toBe(2)
    for (let i = 0; i < 2; i++) third.recordFailure()
    expect(third.remainingMs()).toBe(60_000)
  })

  it('a restored lockedUntil far in the future (clock set back while closed) is clamped', () => {
    const guard = createAttemptGuard({ now: () => 0, initial: { v: 1, failures: 5, lockedUntil: 10 * 3_600_000, lockouts: 1 } })
    expect(guard.remainingMs()).toBe(30_000)
  })

  it('removes the record once everything is clear and ignores malformed records', async () => {
    const store = memoryStore()
    await saveAttempts({ v: 1, failures: 2, lockedUntil: null, lockouts: 0 }, store)
    expect(await loadAttempts(store)).toEqual({ v: 1, failures: 2, lockedUntil: null, lockouts: 0 })
    await saveAttempts({ v: 1, failures: 0, lockedUntil: null, lockouts: 0 }, store)
    expect(store.data.has(ATTEMPTS_STORAGE_KEY)).toBe(false)
    for (const raw of ['', 'nope', '{}', '{"v":2,"failures":1,"lockedUntil":null,"lockouts":0}', '{"v":1,"failures":-1,"lockedUntil":null,"lockouts":0}', '{"v":1,"failures":1,"lockedUntil":"x","lockouts":0}']) {
      expect(parseAttempts(raw)).toBeNull()
    }
    const guard = createAttemptGuard({ initial: null })
    expect(guard.canTry()).toBe(true)
  })

  it('stores under its own Preferences key next to sa.pin', () => {
    expect(ATTEMPTS_STORAGE_KEY).toBe('sa.pin.attempts')
  })
})
