import { type KeyValueStore, preferencesStore } from './pin'

export interface AttemptGuardOptions {
  /** Failures allowed before the cool-down starts. Default 5. */
  maxAttempts?: number
  /**
   * One fixed cool-down length in milliseconds (no escalation). When neither this nor
   * `cooldownStepsMs` is given, the escalating DEFAULT_COOLDOWN_STEPS_MS apply.
   */
  cooldownMs?: number
  /** Escalating cool-downs: the first lock waits steps[0], the next steps[1] … the last repeats. */
  cooldownStepsMs?: readonly number[]
  /** Clock, injectable for tests. Default Date.now. */
  now?: () => number
  /** State to start from (read back from Preferences at boot). Malformed values are ignored. */
  initial?: PersistedAttempts | null
  /** Called with the new state after every change, so it can be persisted. */
  onChange?: (state: PersistedAttempts) => void
}

export interface AttemptState {
  failures: number
  attemptsLeft: number
  locked: boolean
  remainingMs: number
}

/** What survives a restart: kept in Preferences next to `sa.pin`, never in the DB or in backups. */
export interface PersistedAttempts {
  v: 1
  failures: number
  /** Epoch ms the running cool-down ends, or null. */
  lockedUntil: number | null
  /** Cool-downs served since the last correct PIN: picks the next, longer step. */
  lockouts: number
}

export interface AttemptGuard {
  /** False while the cool-down runs. Expiry clears the failure count. */
  canTry(): boolean
  /** Registers a failed attempt; starts the cool-down when the limit is reached. */
  recordFailure(): AttemptState
  /** Call after a successful attempt: clears failures, any lock and the escalation. */
  reset(): void
  /** Milliseconds left in the cool-down, 0 when not locked. */
  remainingMs(): number
  state(): AttemptState
  /** Replaces the in-memory state (boot reads the persisted record after the guard exists). */
  restore(state: PersistedAttempts | null): void
}

export const DEFAULT_MAX_ATTEMPTS = 5
/** 30 s, 1 min, 5 min, 15 min, then 1 h for every further lock until the right PIN is typed. */
export const DEFAULT_COOLDOWN_STEPS_MS: readonly number[] = [30_000, 60_000, 300_000, 900_000, 3_600_000]
export const DEFAULT_COOLDOWN_MS = DEFAULT_COOLDOWN_STEPS_MS[0]!

/** Preferences key, beside PIN_STORAGE_KEY ('sa.pin'). Never written to the database or into backups. */
export const ATTEMPTS_STORAGE_KEY = 'sa.pin.attempts'

const EMPTY: PersistedAttempts = { v: 1, failures: 0, lockedUntil: null, lockouts: 0 }

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 1_000_000 ? value : null
}

/** Parses the stored record; null for anything malformed (a corrupt record starts a fresh count). */
export function parseAttempts(raw: string | null): PersistedAttempts | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const record = value as Record<string, unknown>
    if (record.v !== 1) return null
    const failures = count(record.failures)
    const lockouts = count(record.lockouts)
    const lockedUntil = record.lockedUntil === null ? null : typeof record.lockedUntil === 'number' && Number.isFinite(record.lockedUntil) ? record.lockedUntil : undefined
    if (failures === null || lockouts === null || lockedUntil === undefined) return null
    return { v: 1, failures, lockedUntil, lockouts }
  } catch {
    return null
  }
}

export async function loadAttempts(store: KeyValueStore = preferencesStore): Promise<PersistedAttempts | null> {
  return parseAttempts(await store.get(ATTEMPTS_STORAGE_KEY))
}

export async function saveAttempts(state: PersistedAttempts, store: KeyValueStore = preferencesStore): Promise<void> {
  if (state.failures === 0 && state.lockedUntil === null && state.lockouts === 0) await store.remove(ATTEMPTS_STORAGE_KEY)
  else await store.set(ATTEMPTS_STORAGE_KEY, JSON.stringify(state))
}

/**
 * Brute-force guard for the PIN pad. The failure count, the running cool-down and how many
 * cool-downs were served persist (via `onChange`), so closing the app neither resets the count
 * nor ends a cool-down. Each further lock waits longer (DEFAULT_COOLDOWN_STEPS_MS).
 */
export function createAttemptGuard(options: AttemptGuardOptions = {}): AttemptGuard {
  const maxAttempts = Math.max(1, Math.floor(options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS))
  const rawSteps = options.cooldownStepsMs ?? (options.cooldownMs !== undefined ? [options.cooldownMs] : DEFAULT_COOLDOWN_STEPS_MS)
  const steps = rawSteps.length > 0 ? rawSteps.map((ms) => Math.max(0, ms)) : [0]
  const now = options.now ?? Date.now

  let failures = 0
  let lockedUntil: number | null = null
  let lockouts = 0

  function load(state: PersistedAttempts | null | undefined): void {
    failures = Math.min(state?.failures ?? 0, maxAttempts)
    lockedUntil = state?.lockedUntil ?? null
    lockouts = state?.lockouts ?? 0
  }
  load(options.initial)

  function emit(): void {
    options.onChange?.({ v: 1, failures, lockedUntil, lockouts })
  }

  /** Length of the cool-down that is running (lockouts already counts it). */
  function currentStep(): number {
    return steps[Math.min(Math.max(lockouts - 1, 0), steps.length - 1)]!
  }

  function expireIfDue(): void {
    if (lockedUntil === null) return
    const current = now()
    if (current >= lockedUntil) {
      lockedUntil = null
      failures = 0
      emit()
    } else if (lockedUntil - current > currentStep()) {
      // The clock went backwards (manual change, zone fix, GPS time sync). Never let
      // that stretch the cool-down beyond its nominal length and lock the user out.
      lockedUntil = current + currentStep()
      emit()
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
      if (failures >= maxAttempts) {
        const step = steps[Math.min(lockouts, steps.length - 1)]!
        lockouts += 1
        if (step > 0) lockedUntil = now() + step
        else failures = 0
      }
      emit()
      return snapshot()
    },
    reset() {
      const changed = failures !== 0 || lockedUntil !== null || lockouts !== 0
      load(EMPTY)
      if (changed) emit()
    },
    remainingMs: remaining,
    state: snapshot,
    restore(state) {
      load(state)
    },
  }
}
