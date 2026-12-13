import { useCallback, useEffect, useState } from 'react'

import type { BackupService, SavedBackup } from '@/data/backup'
import type { Database } from '@/data/db/Database'
import { reportError } from '@/data/platform/errorReporting'
import { listBackupLog } from '@/data/repositories'

export interface StoredBackup extends SavedBackup {
  /** From backup_log (the file itself is not opened); false when the log has no row for it. */
  encrypted: boolean
}

export type BackupLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; backups: StoredBackup[] }

/** Joins the stored files with the backup log's `encrypted` flag (newest log row per file wins). */
export function withEncryptedFlags(files: readonly SavedBackup[], log: readonly { fileName: string | null; encrypted: boolean; ok: boolean }[]): StoredBackup[] {
  const encrypted = new Map<string, boolean>()
  for (const entry of log) {
    if (entry.fileName && entry.ok && !encrypted.has(entry.fileName)) encrypted.set(entry.fileName, entry.encrypted)
  }
  return files.map((file) => ({ ...file, encrypted: encrypted.get(file.fileName) ?? false }))
}

/** Stored backups for the screen; `reload()` after any change. */
export function useBackupData(db: Database, service: Pick<BackupService, 'listBackups'>) {
  const [load, setLoad] = useState<BackupLoad>({ state: 'loading' })
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let alive = true
    Promise.all([service.listBackups(), listBackupLog(db, 500)]).then(
      ([files, log]) => {
        if (alive) setLoad({ state: 'ready', backups: withEncryptedFlags(files, log) })
      },
      (err: unknown) => {
        reportError(err, { source: 'backup.list' })
        if (alive) setLoad({ state: 'error' })
      },
    )
    return () => {
      alive = false
    }
  }, [db, service, version])

  return { load, reload }
}
