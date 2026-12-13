import { reportWarning } from '@/data/platform/errorReporting'
import { type AttemptGuard, type PersistedAttempts, createAttemptGuard, loadAttempts, saveAttempts } from '@/data/security'

function persist(state: PersistedAttempts): void {
  saveAttempts(state).catch((err: unknown) => reportWarning(err, { source: 'lock.attempts.save' }))
}

/**
 * One attempt guard for every PIN prompt in the app (lock screen, Me lock, settings
 * confirmations), so closing and reopening a prompt never resets the count or the cool-down.
 * Its state is persisted in Preferences (`sa.pin.attempts`, next to `sa.pin`), so restarting the
 * app does not either; boot calls hydrateLockGuard() before the first lock screen renders.
 */
let shared: AttemptGuard = createAttemptGuard({ onChange: persist })

export function lockGuard(): AttemptGuard {
  return shared
}

/** Reads the persisted failures / cool-down into the shared guard. Never throws. */
export async function hydrateLockGuard(): Promise<void> {
  try {
    shared.restore(await loadAttempts())
  } catch (err) {
    reportWarning(err, { source: 'lock.attempts.load' })
  }
}

/** Tests only: a fresh guard (optionally with a custom clock or limits). */
export function resetLockGuard(guard: AttemptGuard = createAttemptGuard()): void {
  shared = guard
}
