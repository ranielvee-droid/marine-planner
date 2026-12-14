import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb, useSettings } from '@/app/providers'
import type { BackupService } from '@/data/backup'
import { createBackupService } from '@/data/backup'
import { isNative, platform } from '@/data/platform/capacitor'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { hasPin as defaultHasPin } from '@/data/security'
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  FactList,
  IconButton,
  InlineNotice,
  ListGroup,
  ListItem,
  LoadingReveal,
  PageContainer,
  SectionHeader,
  Skeleton,
  StatusChip,
  SuccessCheck,
  Tag,
  toast,
} from '@/design/components'
import { Download, FolderOpen, HardDrive, ICON_SIZES, Lock, RotateCcw, Save, Share2, Trash2 } from '@/design/icons'
import { useSuccessFlash } from '@/design/motionHooks'
import { nowIso } from '@/domain/ids'
import { VerifyPinSheet } from '@/features/lock/VerifyPinSheet'
import { formatNumeral } from '@/lib/format'

import { backupErrorKey } from './backupErrors'
import { BACKUP_DEMO_PASSWORD, takeBackupDemo } from './backupDemo'
import { deriveBackupStatus, formatDateTime, formatSize, newestBackupAt, storageLocationKey, type TimePrefs } from './backupModel'
import { BackupNowSheet } from './BackupNowSheet'
import { BackupSettingsCard } from './BackupSettingsCard'
import { RestoreSheet } from './RestoreSheet'
import { type StoredBackup, useBackupData } from './useBackupData'
import { useRestoreFlow } from './useRestoreFlow'

export interface BackupScreenProps {
  /** Injected in tests; default `createBackupService(db)`. */
  service?: BackupService
  /** Clock for the status chip (tests). */
  now?: () => string
  /** Re-boots the app after a restore (default `location.reload()`). */
  reloadApp?: () => void
  /** Native-only actions (share) are shown when true. Default: the running platform. */
  native?: boolean
  /** Autosave debounce for the settings card (tests pass 0). */
  autosaveDelay?: number
  /** Whether a PIN is stored (tests); production reads Preferences through pin.ts. */
  hasPin?: () => Promise<boolean>
}

type GatedAction = 'backupNow' | 'share' | 'restore'

function defaultReload(): void {
  window.location.reload()
}

/**
 * `/backup`: status of the newest backup, Back up now / Share latest / Restore from file, the
 * stored files with share or download and delete, the automatic-backup settings and how to copy a
 * backup off the device. Tablet: status and actions left, files and settings right.
 */
export default function BackupScreen({
  service: injected,
  now = nowIso,
  reloadApp = defaultReload,
  native = isNative(),
  autosaveDelay,
  hasPin = defaultHasPin,
}: BackupScreenProps = {}) {
  const { t, i18n } = useTranslation('backup')
  const db = useDb()
  const { settings } = useSettings()
  const service = useMemo(() => injected ?? createBackupService(db), [db, injected])
  const { load, reload } = useBackupData(db, service)
  const flow = useRestoreFlow(service)
  const language = i18n.language
  const time = settings.time

  const [nowOpen, setNowOpen] = useState(false)
  const [nowBusy, setNowBusy] = useState(false)
  const [nowError, setNowError] = useState<string | null>(null)
  const [sheetKey, setSheetKey] = useState(0)
  const [toDelete, setToDelete] = useState<StoredBackup | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [keep, setKeep] = useState(settings.backup.keep)
  // Tablets (rich tier): "Back up now" reads "Backed up" with a drawn check for a moment after a backup.
  const [backupsMade, setBackupsMade] = useState(0)
  const backedUpFlash = useSuccessFlash(backupsMade)

  // With the app lock or the Me lock on, a backup (all personal data in one file) is as private as
  // the locked screens: backing up, sharing / downloading and restoring ask for the PIN first.
  const lockOn = settings.security.appLock || settings.security.meLock
  const [pinStored, setPinStored] = useState(false)
  useEffect(() => {
    if (!lockOn) return
    let alive = true
    hasPin().then(
      (exists) => {
        if (alive) setPinStored(exists)
      },
      (err: unknown) => reportError(err, { source: 'backup.hasPin' }),
    )
    return () => {
      alive = false
    }
  }, [hasPin, lockOn])
  const pinGate = lockOn && pinStored
  const [pending, setPending] = useState<{ action: GatedAction; run: () => void } | null>(null)
  const gated = (action: GatedAction, run: () => void): void => {
    if (pinGate) setPending({ action, run })
    else run()
  }

  // Screenshot helper (backupDemo.ts): one encrypted backup next to the boot's automatic one.
  useEffect(() => {
    if (load.state !== 'ready' || !takeBackupDemo()) return
    service
      .backupNow({ password: BACKUP_DEMO_PASSWORD })
      .catch((err: unknown) => reportError(err, { source: 'backup.demo' }))
      .finally(reload)
  }, [load, reload, service])

  // After a restore the in-memory app state (settings, stores) is stale: the app must re-boot. The
  // done panel covers the shell, and leaving it any other way (Android Back) reloads as well, so
  // nothing stale can be written over the restored data.
  const done = flow.state.step === 'done'
  const reloadRef = useRef(reloadApp)
  const reloadedRef = useRef(false)
  useEffect(() => {
    reloadRef.current = reloadApp
  }, [reloadApp])
  const reloadOnce = useCallback(() => {
    if (reloadedRef.current) return
    reloadedRef.current = true
    reloadRef.current()
  }, [])
  useEffect(() => {
    if (!done) return
    return reloadOnce
  }, [done, reloadOnce])

  const openBackupNow = useCallback(() => {
    setNowError(null)
    setSheetKey((k) => k + 1)
    setNowOpen(true)
  }, [])

  const runBackup = async (password: string | undefined): Promise<void> => {
    setNowBusy(true)
    setNowError(null)
    try {
      const result = await service.backupNow({ password })
      void haptics.success()
      setNowOpen(false)
      setBackupsMade((n) => n + 1)
      toast({ message: t('now.done', { name: result.saved.fileName }), kind: 'success' })
      reload()
    } catch (err) {
      reportError(err, { source: 'backup.now' })
      void haptics.error()
      setNowError(backupErrorKey(err))
    } finally {
      setNowBusy(false)
    }
  }

  const shareOrDownload = async (backup: StoredBackup): Promise<void> => {
    try {
      if (native) {
        const shared = await service.share(backup.fileName, { title: backup.fileName, dialogTitle: t('actions.shareLatest') })
        if (shared) void haptics.tap()
      } else if (await service.download(backup.fileName)) {
        toast({ message: t('list.downloaded', { name: backup.fileName }), kind: 'info' })
      }
    } catch (err) {
      reportError(err, { source: 'backup.share' })
      void haptics.error()
      toast({ message: t('list.shareFailed'), kind: 'error' })
    }
  }

  const confirmDelete = async (): Promise<void> => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await service.deleteBackup(toDelete.fileName)
      void haptics.success()
      toast({ message: t('list.deleted'), kind: 'success' })
      setToDelete(null)
      reload()
    } catch (err) {
      reportError(err, { source: 'backup.delete' })
      void haptics.error()
      toast({ message: t('list.deleteFailed'), kind: 'error' })
    } finally {
      setDeleting(false)
    }
  }

  if (flow.state.step === 'done') {
    return <RestoreDone fileName={flow.state.fileName} createdAt={flow.state.manifest.createdAt} time={time} language={language} onReload={reloadOnce} />
  }

  const backups = load.state === 'ready' ? load.backups : []
  const latest = backups[0] ?? null

  const actions = (
    <>
      <Button
        variant="primary"
        leadingIcon={Save}
        onClick={() => gated('backupNow', openBackupNow)}
        // Text state swap on tablets: Back up now → Backing up… → Backed up, with the drawn check.
        loading={nowBusy}
        busyLabel={t('now.backingUp')}
        successLabel={t('now.backedUp')}
        success={backedUpFlash}
        className="grow basis-44"
        data-testid="backup-now"
      >
        {t('actions.backupNow')}
      </Button>
      {native && latest ? (
        <Button variant="secondary" leadingIcon={Share2} onClick={() => gated('share', () => void shareOrDownload(latest))} className="grow basis-44" data-testid="backup-share-latest">
          {t('actions.shareLatest')}
        </Button>
      ) : null}
      <Button
        variant="secondary"
        leadingIcon={FolderOpen}
        loading={flow.state.step === 'picking'}
        onClick={() => gated('restore', () => void flow.start())}
        className="grow basis-44"
        data-testid="backup-restore"
      >
        {t('actions.restore')}
      </Button>
    </>
  )

  const stored = (
    <section aria-labelledby="backup-list-title" className="flex flex-col gap-3" data-testid="backup-detail">
      <SectionHeader as="h2" title={<span id="backup-list-title">{t('list.title')}</span>} description={t('list.description', { count: keep })} />
      {/* Tablets: the stored list crossfades in over its skeleton. Phones: skeleton, then the list. */}
      <LoadingReveal loading={load.state === 'loading'} skeleton={<ListSkeleton />}>
        {load.state === 'error' ? (
          <InlineNotice
            kind="error"
            action={
              <Button variant="ghost" leadingIcon={RotateCcw} onClick={reload}>
                {t('retry')}
              </Button>
            }
          >
            {t('loadError')}
          </InlineNotice>
        ) : backups.length === 0 ? (
          // Flat on the background, with the next step as its CTA (craft rules C19). Tonal: the one
          // filled button of the view stays in the status card above.
          <EmptyState
            data-testid="backup-empty"
            icon={HardDrive}
            headingLevel={3}
            title={t('list.emptyTitle')}
            body={t('list.emptyBody')}
            action={
              <Button variant="tonal" leadingIcon={Save} onClick={() => gated('backupNow', openBackupNow)} disabled={nowBusy} data-testid="backup-empty-now">
                {t('actions.backupNow')}
              </Button>
            }
          />
        ) : (
          <ListGroup label={t('list.title')} data-testid="backup-list" data-has-encrypted={backups.some((b) => b.encrypted)}>
            {backups.map((backup) => (
              <BackupRow
                key={backup.fileName}
                backup={backup}
                time={time}
                language={language}
                native={native}
                onShare={() => gated('share', () => void shareOrDownload(backup))}
                onDelete={() => setToDelete(backup)}
              />
            ))}
          </ListGroup>
        )}
      </LoadingReveal>
    </section>
  )

  return (
    <>
      {/*
        One page on every size (PageContainer, dashboard width). Phone: one column, status with the
        actions first. From 840 dp: two columns that size to their content, the status and the files
        on the left, the automatic-backup settings and the copy-off steps on the right. Sections sit
        32 dp apart, so each heading is nearer its own content than the section above (C15).
      */}
      <PageContainer variant="dashboard" className="grid grid-cols-1 items-start gap-x-6 gap-y-8 pb-24 medium:pb-24 expanded:grid-cols-2" data-testid="backup-hub">
        <div className="flex min-w-0 flex-col gap-8">
          <LoadingReveal loading={load.state === 'loading'} skeleton={<StatusSkeleton />}>
            <StatusCard backups={backups} autoDaily={settings.backup.autoDaily} now={now()} time={time} language={language} error={load.state === 'error'} actions={actions} />
          </LoadingReveal>
          {stored}
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          <BackupSettingsCard delay={autosaveDelay} onKeepChange={setKeep} />
          <UsbSteps native={native} />
        </div>
      </PageContainer>
      <BackupNowSheet
        key={`now-${sheetKey}`}
        open={nowOpen}
        busy={nowBusy}
        errorKey={nowError}
        onCancel={() => setNowOpen(false)}
        onSubmit={(password) => void runBackup(password)}
      />
      <RestoreSheet flow={flow} time={time} language={language} onReload={reloadApp} />
      <VerifyPinSheet
        open={pending !== null}
        title={pending ? t(`pin.${pending.action}`) : ''}
        body={t('pin.body')}
        onVerified={() => {
          const run = pending?.run
          setPending(null)
          run?.()
        }}
        onClose={() => setPending(null)}
      />
      <Dialog
        open={toDelete !== null}
        role="alertdialog"
        onClose={() => {
          if (!deleting) setToDelete(null)
        }}
        title={t('list.deleteTitle')}
        description={toDelete ? t('list.deleteBody', { name: toDelete.fileName }) : undefined}
        actions={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)} disabled={deleting} className="mr-auto">
              {t('now.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={deleting} onClick={() => void confirmDelete()} data-testid="backup-delete-confirm">
              {t('list.deleteConfirm')}
            </Button>
          </>
        }
      />
    </>
  )
}

interface StatusCardProps {
  /** The screen's actions (Back up now filled, the others outlined), in the card footer. */
  actions: ReactNode
  backups: readonly StoredBackup[]
  autoDaily: boolean
  now: string
  time: TimePrefs
  language: string
  error: boolean
}

function StatusCard({ actions, backups, autoDaily, now, time, language, error }: StatusCardProps) {
  const { t } = useTranslation('backup')
  const lastAt = error ? null : newestBackupAt(backups)
  const status = deriveBackupStatus(lastAt, now)
  const ago = status.daysAgo === null ? '' : status.daysAgo === 0 ? t('status.agoToday') : t('status.agoDays', { count: status.daysAgo })
  return (
    <Card as="section" aria-labelledby="backup-status-title" data-testid="backup-status" data-freshness={status.freshness} className="@container">
      <CardHeader trailing={error ? null : <StatusChip kind={status.kind} label={t(status.labelKey)} />}>
        <CardTitle as="h2" id="backup-status-title">
          {t('status.title')}
        </CardTitle>
      </CardHeader>
      <dl className="m-0 mt-2 grid grid-cols-1 @lg:grid-cols-2 @lg:gap-x-6 @lg:[&>*:nth-child(2)]:border-t-0">
        <StatusRow label={t('status.lastBackup')}>
          {lastAt ? (
            <>
              <span className="numerals block text-numeral-fg">{formatDateTime(lastAt, time, language)}</span>
              <span className="block text-label font-body text-text-muted">{ago}</span>
            </>
          ) : (
            t('status.never')
          )}
        </StatusRow>
        <StatusRow label={t('status.auto')}>{autoDaily ? t('status.on') : t('status.off')}</StatusRow>
        <StatusRow label={t('status.stored')}>{error ? '—' : <span className="numerals text-numeral-fg">{formatNumeral(backups.length)}</span>}</StatusRow>
        <StatusRow label={t('status.location.label')}>{t(storageLocationKey(platform()))}</StatusRow>
      </dl>
      <div className="mt-2 flex flex-wrap gap-2 border-t border-divider pt-4" data-testid="backup-actions">
        {actions}
      </div>
    </Card>
  )
}

/** Label above value; two rows side by side once the card is wide (container query on the card). */
function StatusRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 flex-col justify-center gap-0.5 border-divider py-2 not-first:border-t">
      <dt className="text-label font-strong text-text-muted">{label}</dt>
      <dd className="m-0 text-body break-words text-text">{children}</dd>
    </div>
  )
}

interface BackupRowProps {
  backup: StoredBackup
  time: TimePrefs
  language: string
  native: boolean
  onShare: () => void
  onDelete: () => void
}

function BackupRow({ backup, time, language, native, onShare, onDelete }: BackupRowProps) {
  const { t } = useTranslation('backup')
  return (
    <ListItem
      leadingIcon={backup.encrypted ? Lock : HardDrive}
      data-testid="backup-row"
      title={<span className="numerals block text-body font-strong">{formatDateTime(backup.createdAt, time, language)}</span>}
      supporting={
        // Date (the title), then the file, then its facts as separate items: never joined with a dot (D2).
        <span className="flex flex-col gap-1.5">
          <span className="font-body text-caption break-all">{backup.fileName}</span>
          <FactList
            className="items-center gap-y-1.5"
            facts={[
              { id: 'size', label: t('list.size'), value: formatSize(backup.sizeBytes), numeric: true },
              backup.encrypted ? <Tag key="encrypted" size="sm" icon={Lock} label={t('list.encrypted')} /> : null,
            ]}
          />
        </span>
      }
      trailing={
        <>
          <IconButton
            icon={native ? Share2 : Download}
            label={native ? t('actions.share', { name: backup.fileName }) : t('actions.download', { name: backup.fileName })}
            onClick={onShare}
          />
          <IconButton icon={Trash2} label={t('actions.delete', { name: backup.fileName })} onClick={onDelete} />
        </>
      }
    />
  )
}

/** How to copy a backup off the device: guidance, so it sits flat on the background (soft-surface §5b). */
function UsbSteps({ native }: { native: boolean }) {
  const { t } = useTranslation('backup')
  const steps = native ? ['usb.android1', 'usb.android2', 'usb.android3'] : ['usb.web1', 'usb.web2', 'usb.web3']
  return (
    <section aria-labelledby="backup-usb-title" className="flex flex-col gap-3" data-testid="backup-usb">
      <SectionHeader as="h2" title={<span id="backup-usb-title">{t('usb.title')}</span>} description={t('usb.body')} className="mb-0" />
      <ol className="m-0 flex max-w-[68ch] list-none flex-col gap-2 p-0">
        {steps.map((key, index) => (
          <li key={key} className="flex gap-3 text-left text-body text-text">
            <span aria-hidden className="numerals w-5 shrink-0 text-right text-text-muted">
              {index + 1}
            </span>
            <span className="min-w-0">{t(key)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function RestoreDone({ fileName, createdAt, time, language, onReload }: { fileName: string; createdAt: string; time: TimePrefs; language: string; onReload: () => void }) {
  const { t } = useTranslation('backup')
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-done-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-bg pt-safe pb-safe px-safe"
      data-testid="restore-done"
    >
      {/* The end of the flow (peak-end, craft rules E20): the drawn success check, then the next step. */}
      <div className="flex w-full max-w-md flex-col items-start gap-4 p-4 text-left medium:p-6">
        <SuccessCheck size={ICON_SIZES.xl} />
        <h2 id="restore-done-title" className="text-headline font-strong text-balance text-text">
          {t('restore.doneTitle')}
        </h2>
        <p className="text-body text-text-muted">{t('restore.doneBody', { name: fileName })}</p>
        <p className="text-body text-text-muted">
          {t('restore.doneCreated')} <span className="numerals text-text">{formatDateTime(createdAt, time, language)}</span>
        </p>
        <Button variant="primary" size="lg" fullWidth leadingIcon={RotateCcw} onClick={onReload} data-testid="restore-reload">
          {t('restore.reload')}
        </Button>
      </div>
    </div>
  )
}

function StatusSkeleton() {
  return (
    <Card aria-hidden data-testid="backup-loading" className="flex flex-col gap-3">
      <Skeleton width="60%" height={28} />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} height={48} />
      ))}
    </Card>
  )
}

function ListSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-2">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} height={72} />
      ))}
    </div>
  )
}
