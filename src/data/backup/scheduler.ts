/**
 * Backup scheduler (docs/architecture.md §8). Pure decisions plus one runner with injected
 * dependencies, called on boot and on resume:
 * - `autoDaily` and the last auto backup is 24 h or more ago → create an `auto` backup,
 *   prune to `keep`, log it, store `lastAutoAt`.
 * - `lastReminderAt` older than `reminderDays` → the Dashboard shows the "copy a backup" card.
 */
import type { Database } from '@/data/db/Database'
import type { BackupLogInput } from '@/data/repositories/backupLog'
import type { Settings } from '@/domain/settings'
import type { CreatedBackup } from './export'
import { uniqueBackupFileName } from './format'
import type { BackupStore } from './storage'

export type BackupSettings = Settings['backup']

export const DAY_MS = 24 * 60 * 60 * 1000
export const AUTO_BACKUP_INTERVAL_MS = DAY_MS

function toMs(iso: string | undefined): number | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? null : ms
}

/**
 * Due when auto backups are on and the last one is missing, unreadable, at least 24 h old,
 * or in the future (the clock was set back; better one extra backup than none for days).
 */
export function shouldAutoBackup(settings: BackupSettings, nowIso: string): boolean {
  if (!settings.autoDaily) return false
  const now = toMs(nowIso)
  if (now === null) return false
  const last = toMs(settings.lastAutoAt)
  if (last === null) return true
  if (last > now) return true
  return now - last >= AUTO_BACKUP_INTERVAL_MS
}

/**
 * False when reminders are off (`reminderDays` 0). Otherwise true when the last reminder (or acknowledgement) is `reminderDays` or more ago, or in the
 * future. With no `lastReminderAt` there is nothing to measure from yet: false (the runner
 * starts the clock).
 */
export function shouldShowReminder(settings: BackupSettings, nowIso: string): boolean {
  const now = toMs(nowIso)
  const last = toMs(settings.lastReminderAt)
  if (settings.reminderDays <= 0) return false
  if (now === null || last === null) return false
  if (last > now) return true
  return now - last >= settings.reminderDays * DAY_MS
}

/** The settings repository methods the runner needs. */
export interface SchedulerSettingsRepo {
  get(db: Database, key: 'backup'): Promise<BackupSettings>
  patch(db: Database, key: 'backup', patch: Partial<BackupSettings>): Promise<BackupSettings>
}

export interface SchedulerDeps {
  db: Database
  settingsRepo: SchedulerSettingsRepo
  store: BackupStore
  nowIso: () => string
  /** Creates an `auto` backup (already bound to app version, device, attachments). */
  createBackup: () => Promise<Pick<CreatedBackup, 'bytes' | 'fileName' | 'encrypted'>>
  /** Writes a backup_log row (normally `backupLogRepo.add` bound to the db). */
  log: (entry: BackupLogInput) => Promise<unknown>
}

export type AutoBackupOutcome = 'created' | 'not-due' | 'disabled' | 'failed'

export interface SchedulerResult {
  autoBackup: AutoBackupOutcome
  fileName?: string
  error?: unknown
  /** Files removed by pruning. */
  pruned: string[]
  pruneError?: unknown
  /** The backup was saved but its backup_log row could not be written. */
  logError?: unknown
  showReminder: boolean
}

const running = new WeakMap<Database, Promise<SchedulerResult>>()

/** Runs one scheduler pass. Concurrent calls for the same database share one pass. */
export function runBackupScheduler(deps: SchedulerDeps): Promise<SchedulerResult> {
  const existing = running.get(deps.db)
  if (existing) return existing
  const pass = runPass(deps).finally(() => running.delete(deps.db))
  running.set(deps.db, pass)
  return pass
}

async function runPass(deps: SchedulerDeps): Promise<SchedulerResult> {
  const { db, settingsRepo, store, log } = deps
  let settings = await settingsRepo.get(db, 'backup')
  const now = deps.nowIso()

  if (!settings.lastReminderAt) {
    // First run: start the reminder clock now so a fresh install is not nagged on day one.
    settings = await settingsRepo.patch(db, 'backup', { lastReminderAt: now })
  }

  const result: SchedulerResult = { autoBackup: settings.autoDaily ? 'not-due' : 'disabled', pruned: [], showReminder: shouldShowReminder(settings, now) }
  if (!shouldAutoBackup(settings, now)) return result

  let fileName: string | undefined
  try {
    const backup = await deps.createBackup()
    const existing = await store.list().catch(() => [])
    fileName = uniqueBackupFileName(backup.fileName, existing.map((b) => b.fileName))
    const saved = await store.save(fileName, backup.bytes)
    // The file is safe on disk: record that first, so a failing log write cannot make every
    // later boot create another backup.
    await settingsRepo.patch(db, 'backup', { lastAutoAt: now })
    try {
      await log({ kind: 'auto', at: now, fileName: saved.fileName, sizeBytes: saved.sizeBytes, encrypted: backup.encrypted, ok: true })
    } catch (err) {
      result.logError = err
    }
    result.autoBackup = 'created'
    result.fileName = saved.fileName
  } catch (err) {
    result.autoBackup = 'failed'
    result.error = err
    const message = err instanceof Error ? err.message : String(err)
    await log({ kind: 'auto', at: now, fileName: fileName ?? null, ok: false, message }).catch(() => undefined)
    return result
  }

  try {
    result.pruned = await store.prune(settings.keep)
  } catch (err) {
    result.pruneError = err
  }
  return result
}

/** Marks the backup reminder as seen (Dashboard card dismissed or a backup copied). */
export async function acknowledgeReminder(db: Database, settingsRepo: SchedulerSettingsRepo, nowIso: string): Promise<BackupSettings> {
  return settingsRepo.patch(db, 'backup', { lastReminderAt: nowIso })
}
