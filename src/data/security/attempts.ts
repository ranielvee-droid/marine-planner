export interface AttemptGuardOptions {
  /** Failures allowed before the cool-down starts. Default 5. */
  maxAttempts?: number
  /** Length of the cool-down in milliseconds. Default 30 000. */
  cooldownMs?: number
  /** Clock, injectable for tests. Default Date.now. */
  now?: () => number
}

export interface AttemptState {
  failures: number
  attemptsLeft: number
  locked: boolean
  remainingMs: number
}

export interface AttemptGuard {
  /** False while the cool-down runs. Expiry clears the failure count. */
  canTry(): boolean
  /** Registers a failed attempt; starts the cool-down when the limit is reached. */
  recordFailure(): AttemptState
  /** Call after a successful attempt. */
  reset(): void
  /** Milliseconds left in the cool-down, 0 when not locked. */
  remainingMs(): number
  state(): AttemptState
}

export const DEFAULT_MAX_ATTEMPTS = 5
export const DEFAULT_COOLDOWN_MS = 30_000

/** In-memory brute-force guard for the PIN pad. It deliberately does not persist: a restart costs the attacker time anyway. */
export function createAttemptGuard(options: AttemptGuardOptions = {}): AttemptGuard {
  const maxAttempts = Math.max(1, Math.floor(options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS))
  const cooldownMs = Math.max(0, options.cooldownMs ?? DEFAULT_COOLDOWN_MS)
  const now = options.now ?? Date.now

  let failures = 0
  let lockedUntil: number | null = null

  function expireIfDue(): void {
    if (lockedUntil === null) return
    const current = now()
    if (current >= lockedUntil) {
      lockedUntil = null
      failures = 0
    } else if (lockedUntil - current > cooldownMs) {
      // The clock went backwards (manual change, zone fix, GPS time sync). Never let
      // that stretch the cool-down beyond its nominal length and lock the user out.
      lockedUntil = current + cooldownMs
    }
  }

  function remaining(): number {
    expireIfDue()
    return lockedUntil === null ? 0 : Math.max(0, lockedUntil - now())
  }

  function snapshot(): AttemptState {
    const remainingMs = remaining()
    return {
      failures,
      attemptsLeft: Math.max(0, maxAttempts - failures),
      locked: lockedUntil !== null,
      remainingMs,
    }
  }

  return {
    canTry() {
      expireIfDue()
      return lockedUntil === null
    },
    recordFailure() {
      expireIfDue()
      if (lockedUntil !== null) return snapshot()
      failures += 1
      if (failures >= maxAttempts) lockedUntil = now() + cooldownMs
      return snapshot()
    },
    reset() {
      failures = 0
      lockedUntil = null
    },
    remainingMs: remaining,
    state: snapshot,
  }
}
