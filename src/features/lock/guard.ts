import { type AttemptGuard, createAttemptGuard } from '@/data/security'

/**
 * One attempt guard for every PIN prompt in the app (lock screen, Me lock, settings
 * confirmations), so closing and reopening a prompt never resets the count or the cool-down.
 * In memory on purpose (see attempts.ts): a restart costs an attacker time anyway.
 */
let shared: AttemptGuard = createAttemptGuard()

export function lockGuard(): AttemptGuard {
  return shared
}

/** Tests only: a fresh guard (optionally with a custom clock or limits). */
export function resetLockGuard(guard: AttemptGuard = createAttemptGuard()): void {
  shared = guard
}
