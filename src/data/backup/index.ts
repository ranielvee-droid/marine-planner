/**
 * Backup & restore public API (docs/architecture.md §8) and the `BackupService` facade used by
 * the Backup screens and the boot sequence.
 */
import { Capacitor } from '@capacitor/core'
import { FilePicker } from '@capawesome/capacitor-file-picker'
import type { Database } from '@/data/db/Database'
import { addBackupLog } from '@/data/repositories/backupLog'
import { ensureDeviceSetting, getSetting, patchSetting } from '@/data/repositories/settings'
import { appVersion as platformAppVersion } from '@/data/platform/capacitor'
import { type Bytes, readFileBytes } from '@/data/platform/files'
import { reportWarning } from '@/data/platform/errorReporting'
import { nowIso as defaultNowIso } from '@/domain/ids'
import type { BackupKind } from '@/domain/types'
import { type AttachmentFileStore, getDefaultAttachmentStore } from '@/data/attachments/store'
import { type AttachmentRef, type CreatedBackup, createBackup } from './export'
import { BACKUP_EXTENSION, type Manifest, detectContainer, uniqueBackupFileName } from './format'
import { type InspectResult, inspectBackup, restoreBackup } from './import'
import { type SchedulerResult, type SchedulerSettingsRepo, acknowledgeReminder, runBackupScheduler } from './scheduler'
import { type BackupStore, type SavedBackup, type ShareOptions, createBackupStore, downloadBackup, shareBackup } from './storage'

export * from './format'
export * from './crypto'
export * from './export'
export * from './import'
export * from './scheduler'
export * from './storage'

export interface BackupServiceDeps {
  store?: BackupStore
  /** App version written into manifests (default: from the native shell / Vite env). */
  appVersion?: () => Promise<string> | string
  /**
   * Where scans and photos live. Default: the platform store (`getDefaultAttachmentStore()`), so
   * backups carry the files and a restore writes them back. `null` leaves files out entirely.
   * `readAttachment` / `writeAttachment` override the store's read / write.
   */
  attachmentStore?: AttachmentFileStore | null
  readAttachment?: (ref: AttachmentRef) => Promise<Uint8Array | null>
  writeAttachment?: (id: string, bytes: Uint8Array) => Promise<void>
  /** Clock (tests). */
  now?: () => Date
  /** Picks a file and returns its bytes; default uses the file picker / `<input type=file>`. */
  pickFile?: () => Promise<PickedBackupFile | null>
}

export interface PickedBackupFile {
  fileName: string
  bytes: Bytes
}

export interface BackupNowResult {
  saved: SavedBackup
  manifest: Manifest
  encrypted: boolean
  pruned: string[]
}

export interface BackupService {
  readonly store: BackupStore
  backupNow(options?: { password?: string; kind?: Extract<BackupKind, 'manual' | 'auto' | 'pre-restore'> }): Promise<BackupNowResult>
  listBackups(): Promise<SavedBackup[]>
  readBackup(fileName: string): Promise<Bytes>
  inspect(bytes: Uint8Array, password?: string): Promise<InspectResult>
  /** Writes a `pre-restore` backup, then restores. Logs both. */
  restoreFrom(bytes: Uint8Array, options?: { password?: string; fileName?: string }): Promise<Manifest>
  deleteBackup(fileName: string): Promise<void>
  importFromFile(): Promise<PickedBackupFile | null>
  share(fileName: string, options?: ShareOptions): Promise<boolean>
  download(fileName: string): Promise<boolean>
  runScheduler(): Promise<SchedulerResult>
  acknowledgeReminder(): Promise<void>
}

const settingsAccess: SchedulerSettingsRepo = { get: getSetting, patch: patchSetting }

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function createBackupService(db: Database, deps: BackupServiceDeps = {}): BackupService {
  const store = deps.store ?? createBackupStore()
  const clock = deps.now ?? (() => new Date())
  const getVersion = async (): Promise<string> => (deps.appVersion ? deps.appVersion() : (await platformAppVersion()).version)
  const attachmentStore = deps.attachmentStore === undefined ? getDefaultAttachmentStore() : deps.attachmentStore
  const readAttachment = deps.readAttachment ?? (attachmentStore ? (ref: AttachmentRef) => attachmentStore.read(ref.id) : undefined)
  const writeAttachment = deps.writeAttachment ?? (attachmentStore ? (id: string, bytes: Uint8Array) => attachmentStore.write(id, bytes) : undefined)

  async function build(kind: BackupKind, password?: string): Promise<CreatedBackup> {
    const device = await ensureDeviceSetting(db)
    return createBackup(db, {
      kind,
      password,
      appVersion: await getVersion(),
      device: { id: device.id, name: device.name },
      readAttachment,
      now: clock,
    })
  }

  async function saveUnique(backup: CreatedBackup): Promise<SavedBackup> {
    const existing = await store.list().catch(() => [])
    const name = uniqueBackupFileName(backup.fileName, existing.map((b) => b.fileName))
    return store.save(name, backup.bytes)
  }

  async function backupNow(options: { password?: string; kind?: 'manual' | 'auto' | 'pre-restore' } = {}): Promise<BackupNowResult> {
    const kind = options.kind ?? 'manual'
    let backup: CreatedBackup | undefined
    try {
      backup = await build(kind, options.password)
      const saved = await saveUnique(backup)
      // The file is saved; a failing log write must not report the backup as failed.
      await addBackupLog(db, { kind, at: clock().toISOString(), fileName: saved.fileName, sizeBytes: saved.sizeBytes, encrypted: backup.encrypted }).catch((err: unknown) =>
        reportWarning(err, { source: 'backup.log' }),
      )
      let pruned: string[] = []
      if (kind !== 'pre-restore') {
        try {
          pruned = await store.prune((await getSetting(db, 'backup')).keep)
        } catch (err) {
          reportWarning(err, { source: 'backup.prune' })
        }
      }
      return { saved, manifest: backup.manifest, encrypted: backup.encrypted, pruned }
    } catch (err) {
      await addBackupLog(db, { kind, at: clock().toISOString(), fileName: backup?.fileName ?? null, ok: false, message: messageOf(err), encrypted: backup?.encrypted ?? false }).catch(
        () => undefined,
      )
      throw err
    }
  }

  async function restoreFrom(bytes: Uint8Array, options: { password?: string; fileName?: string } = {}): Promise<Manifest> {
    // Restoring an encrypted backup means the user chose a password for this data: the safety copy
    // of the current data is written with the same password, never as a readable plain file.
    const encryptedSource = detectContainer(bytes) === 'encrypted'
    const safetyPassword = encryptedSource && options.password ? options.password : undefined
    try {
      const manifest = await restoreBackup(db, bytes, {
        password: options.password,
        beforeReplace: async () => {
          await backupNow({ kind: 'pre-restore', password: safetyPassword })
        },
        writeAttachment,
        onWarning: (message, err) => reportWarning(err, { source: 'backup.restore', message }),
      })
      if (attachmentStore) {
        // Files of the replaced data that the backup does not reference are orphans now.
        await removeUnreferencedFiles(db, attachmentStore).catch((err: unknown) => reportWarning(err, { source: 'backup.restore.cleanup' }))
      }
      await addBackupLog(db, {
        kind: 'restore',
        at: clock().toISOString(),
        fileName: options.fileName ?? null,
        sizeBytes: bytes.length,
        encrypted: encryptedSource,
      }).catch((err: unknown) => reportWarning(err, { source: 'backup.log' }))
      return manifest
    } catch (err) {
      await addBackupLog(db, { kind: 'restore', at: clock().toISOString(), fileName: options.fileName ?? null, ok: false, message: messageOf(err) }).catch(() => undefined)
      throw err
    }
  }

  return {
    store,
    backupNow,
    listBackups: () => store.list(),
    readBackup: (fileName) => store.read(fileName),
    inspect: (bytes, password) => inspectBackup(bytes, password),
    restoreFrom,
    deleteBackup: (fileName) => store.remove(fileName),
    importFromFile: () => (deps.pickFile ?? pickBackupFile)(),
    share: async (fileName, options) => shareBackup(fileName, await store.read(fileName), options),
    download: async (fileName) => downloadBackup(fileName, await store.read(fileName)),
    runScheduler: () =>
      runBackupScheduler({
        db,
        settingsRepo: settingsAccess,
        store,
        nowIso: () => (deps.now ? clock().toISOString() : defaultNowIso()),
        createBackup: () => build('auto'),
        log: (entry) => addBackupLog(db, entry),
      }),
    acknowledgeReminder: async () => {
      await acknowledgeReminder(db, settingsAccess, clock().toISOString())
    },
  }
}

/** Deletes stored files that no attachment row references (after a restore replaced the rows). */
async function removeUnreferencedFiles(db: Database, store: AttachmentFileStore): Promise<void> {
  const ids = new Set((await db.query<{ id: string }>('SELECT id FROM attachment')).map((r) => r.id))
  for (const id of await store.list()) {
    if (!ids.has(id)) await store.remove(id)
  }
}

function isCancel(err: unknown): boolean {
  return /cancel/i.test(messageOf(err))
}

/** Lets the user pick one backup file: the system file picker on native, `<input type=file>` on web. */
export async function pickBackupFile(): Promise<PickedBackupFile | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const result = await FilePicker.pickFiles({ limit: 1, readData: true })
      const file = result.files[0]
      if (!file) return null
      return { fileName: file.name, bytes: await readFileBytes(file) }
    } catch (err) {
      if (isCancel(err)) return null
      throw err
    }
  }
  return pickWithInput()
}

/** Web fallback: a hidden file input. Resolves null when the dialog is cancelled. */
export function pickWithInput(doc: Document = document): Promise<PickedBackupFile | null> {
  return new Promise((resolve, reject) => {
    const input = doc.createElement('input')
    input.type = 'file'
    input.accept = `${BACKUP_EXTENSION},application/octet-stream,application/zip`
    input.style.display = 'none'
    let settled = false
    const finish = (value: PickedBackupFile | null, error?: unknown): void => {
      if (settled) return
      settled = true
      input.remove()
      if (error !== undefined) reject(error)
      else resolve(value)
    }
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) {
        finish(null)
        return
      }
      readFileBytes({ name: file.name, blob: file }).then(
        (bytes) => finish({ fileName: file.name, bytes }),
        (err: unknown) => finish(null, err),
      )
    })
    input.addEventListener('cancel', () => finish(null))
    doc.body.appendChild(input)
    input.click()
  })
}
