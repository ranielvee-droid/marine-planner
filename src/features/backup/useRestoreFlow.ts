/**
 * Restore from a file, step by step: pick -> inspect (ask for the password when the file is
 * encrypted) -> preview -> restore -> done. Nothing touches the database before `confirm()`;
 * `restoreFrom` writes a pre-restore backup first. The state is a plain union so the sheet
 * renders exactly one step.
 */
import { useCallback, useRef, useState } from 'react'

import type { BackupService, InspectResult, Manifest, PickedBackupFile } from '@/data/backup'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'

import { backupErrorKey, isPasswordError } from './backupErrors'

export type RestoreState =
  | { step: 'idle' }
  | { step: 'picking' }
  | { step: 'inspecting'; file: PickedBackupFile }
  | { step: 'password'; file: PickedBackupFile; errorKey: string | null }
  | { step: 'preview'; file: PickedBackupFile; result: InspectResult; password?: string }
  | { step: 'restoring'; file: PickedBackupFile; result: InspectResult; password?: string }
  | { step: 'done'; manifest: Manifest; fileName: string }
  | { step: 'failed'; errorKey: string; file?: PickedBackupFile; result?: InspectResult; password?: string }

export interface RestoreFlow {
  state: RestoreState
  /** Opens the file picker (cancel returns to idle silently). */
  start: () => Promise<void>
  /** Re-inspects an encrypted file with the typed password. */
  unlock: (password: string) => Promise<void>
  /** Runs the restore after the preview was confirmed. */
  confirm: () => Promise<void>
  /** Closes the flow (not while restoring). */
  cancel: () => void
}

export function useRestoreFlow(service: Pick<BackupService, 'importFromFile' | 'inspect' | 'restoreFrom'>): RestoreFlow {
  const [state, setState] = useState<RestoreState>({ step: 'idle' })
  const stateRef = useRef(state)
  const set = useCallback((next: RestoreState) => {
    stateRef.current = next
    setState(next)
  }, [])

  const inspect = useCallback(
    async (file: PickedBackupFile, password?: string) => {
      try {
        const result = await service.inspect(file.bytes, password)
        set({ step: 'preview', file, result, password })
      } catch (err) {
        if (isPasswordError(err)) {
          // A first look without a password is how we learn a file is encrypted: no error text then.
          set({ step: 'password', file, errorKey: password === undefined ? null : backupErrorKey(err) })
          if (password !== undefined) void haptics.error()
          return
        }
        reportError(err, { source: 'backup.inspect' })
        void haptics.error()
        set({ step: 'failed', errorKey: backupErrorKey(err), file })
      }
    },
    [service, set],
  )

  const start = useCallback(async () => {
    const step = stateRef.current.step
    if (step === 'picking' || step === 'inspecting' || step === 'restoring') return
    set({ step: 'picking' })
    let file: PickedBackupFile | null
    try {
      file = await service.importFromFile()
    } catch (err) {
      reportError(err, { source: 'backup.pick' })
      set({ step: 'failed', errorKey: backupErrorKey(err) })
      return
    }
    if (!file) {
      set({ step: 'idle' })
      return
    }
    set({ step: 'inspecting', file })
    await inspect(file)
  }, [inspect, service, set])

  const unlock = useCallback(
    async (password: string) => {
      const current = stateRef.current
      if (current.step !== 'password') return
      set({ step: 'inspecting', file: current.file })
      await inspect(current.file, password)
    },
    [inspect, set],
  )

  const confirm = useCallback(async () => {
    const current = stateRef.current
    if (current.step !== 'preview') return
    const { file, result, password } = current
    set({ step: 'restoring', file, result, password })
    try {
      const manifest = await service.restoreFrom(file.bytes, { password, fileName: file.fileName })
      void haptics.success()
      set({ step: 'done', manifest, fileName: file.fileName })
    } catch (err) {
      reportError(err, { source: 'backup.restore' })
      void haptics.error()
      set({ step: 'failed', errorKey: backupErrorKey(err), file, result, password })
    }
  }, [service, set])

  const cancel = useCallback(() => {
    if (stateRef.current.step === 'restoring') return
    set({ step: 'idle' })
  }, [set])

  return { state, start, unlock, confirm, cancel }
}
