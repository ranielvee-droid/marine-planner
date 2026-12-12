import { create } from 'zustand'

import type { DatabaseBackend } from '@/data/platform/initPlatform'

/**
 * Cross-cutting shell state that is not persisted (persistent data always goes through the
 * repositories). Feature screens read it; only the shell writes it.
 *
 * - `backupReminder`: the backup scheduler says the "copy a backup off the device" reminder is due.
 *   The Dashboard shows its card while this is true and calls `createBackupService(db).acknowledgeReminder()`
 *   then `useShellStore.getState().setBackupReminder(false)` when the user dismisses it.
 * - `backend`: which database backend boot ended up with (`sqljs` = the web fallback is in use).
 */
export interface ShellState {
  backupReminder: boolean
  backend: DatabaseBackend | null
  setBackupReminder: (value: boolean) => void
  setBackend: (backend: DatabaseBackend) => void
}

export const useShellStore = create<ShellState>((set) => ({
  backupReminder: false,
  backend: null,
  setBackupReminder: (backupReminder) => set((state) => (state.backupReminder === backupReminder ? state : { backupReminder })),
  setBackend: (backend) => set({ backend }),
}))

/** Test helper. */
export function resetShellStore(): void {
  useShellStore.setState({ backupReminder: false, backend: null })
}
