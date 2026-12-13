import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useSettings } from '@/app/providers'
import { useShellStore } from '@/app/shellStore'
import { createBackupService, shouldShowReminder } from '@/data/backup'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, Card, CardHeader, CardTitle, InlineNotice, Skeleton, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { RotateCcw } from '@/design/icons'
import { todayYmd } from '@/lib/dates'
import { useWindowClass } from '@/lib/layout'

import { BackupCard } from './cards/BackupCard'
import { EXPIRING_WINDOW_MONTHS, GRID_STYLE, chooseLayout } from './layout'
import { ContractCard } from './cards/ContractCard'
import { QuickActions } from './cards/QuickActions'
import { RestHoursCard } from './cards/RestHoursCard'
import { StatusCountCard } from './cards/StatusCountCard'
import { TodayCard } from './cards/TodayCard'
import { useDashboardItems } from './statusProvider'
import { useClock } from './useClock'
import { useDashboardData, useLastBackup } from './useDashboardData'

function useContainerSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const host = ref.current?.closest('main') ?? ref.current?.parentElement
    if (!host) return
    const read = (): void => setSize((prev) => (prev.width === host.clientWidth && prev.height === host.clientHeight ? prev : { width: host.clientWidth, height: host.clientHeight }))
    read()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', read)
      return () => window.removeEventListener('resize', read)
    }
    const observer = new ResizeObserver(read)
    observer.observe(host)
    return () => observer.disconnect()
  }, [ref])
  return size
}

function area(name: string, enabled: boolean): CSSProperties | undefined {
  return enabled ? { gridArea: name } : undefined
}

/** The Dashboard (Home tab). */
export default function DashboardScreen() {
  const { t, i18n } = useTranslation('home')
  const db = useDb()
  const { settings, patchSetting } = useSettings()
  const navigate = useNavigate()
  const windowClass = useWindowClass()
  const rootRef = useRef<HTMLDivElement>(null)
  const size = useContainerSize(rootRef)
  const { layout, fit } = chooseLayout(windowClass, size.width, size.height)
  const grid = layout !== 'stack'

  const now = useClock(1000)
  const nowIso = new Date(now).toISOString()
  const shipToday = todayYmd(settings.time.zoneOffsetMinutes, now)
  const language = i18n.language

  const { result: data, reload } = useDashboardData()
  const { result: lastBackup, reload: reloadBackup } = useLastBackup()
  const items = useDashboardItems(db, shipToday, EXPIRING_WINDOW_MONTHS)

  // Backup reminder: the scheduler's flag (shell store) or the setting itself says it is due.
  const storeReminder = useShellStore((s) => s.backupReminder)
  const [reminderHidden, setReminderHidden] = useState(false)
  const showReminder = !reminderHidden && (storeReminder || shouldShowReminder(settings.backup, nowIso))

  const [backingUp, setBackingUp] = useState(false)
  const busyRef = useRef(false)
  const backUpNow = async (): Promise<void> => {
    if (busyRef.current) return
    busyRef.current = true
    setBackingUp(true)
    try {
      await createBackupService(db).backupNow()
      void haptics.success()
      toast({ message: t('backup.saved'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'home.backupNow' })
      void haptics.error()
      toast({ message: t('backup.failed'), kind: 'error', action: { label: t('retry'), onAction: () => void backUpNow() } })
    } finally {
      busyRef.current = false
      setBackingUp(false)
      reloadBackup()
    }
  }

  const reminderDone = async (): Promise<void> => {
    setReminderHidden(true)
    useShellStore.getState().setBackupReminder(false)
    try {
      await patchSetting('backup', { lastReminderAt: new Date().toISOString() })
      void haptics.success()
    } catch (err) {
      reportError(err, { source: 'home.reminder' })
      void haptics.error()
      toast({ message: t('backup.reminderSaveFailed'), kind: 'error' })
    }
  }

  const reminderLater = (): void => {
    setReminderHidden(true)
    useShellStore.getState().setBackupReminder(false)
  }

  const goShip = useCallback(() => void navigate('/ship'), [navigate])
  const goSettings = useCallback(() => void navigate('/settings'), [navigate])

  const cell = cn(fit && 'h-full min-h-0 overflow-y-auto overscroll-contain')
  const ready = data.state === 'ready' ? data.data : null

  return (
    <div
      ref={rootRef}
      data-testid="dashboard"
      data-layout={layout}
      data-fit={fit || undefined}
      className={cn('flex flex-col gap-4 p-4 medium:gap-5 medium:p-6', fit && 'h-full min-h-0')}
    >
      <div
        data-testid="dashboard-grid"
        className={cn(grid ? 'grid gap-4 medium:gap-5' : 'flex flex-col gap-4', fit && 'min-h-0 flex-1')}
        style={grid ? (fit ? GRID_STYLE[layout].fit : GRID_STYLE[layout].flow) : undefined}
      >
        {ready ? (
          <TodayCard
            className={cell}
            style={area('today', grid)}
            now={now}
            time={settings.time}
            schedule={ready.schedule}
            hasContract={ready.assignment !== null}
            language={language}
            onSetWatch={goShip}
            large={fit && size.width >= 1000}
          />
        ) : data.state === 'error' ? (
          <LoadErrorCard testId="home-today-error" title={t('today.title')} className={cell} style={area('today', grid)} onRetry={reload} />
        ) : (
          <CardSkeleton className={cell} style={area('today', grid)} rows={3} />
        )}

        {/* Overdue and expiring sit side by side on phones; the order stays the owner's. */}
        <div className={cn(grid ? 'contents' : 'grid grid-cols-1 gap-4 min-[400px]:grid-cols-2')}>
          <StatusCountCard variant="overdue" items={items} windowMonths={EXPIRING_WINDOW_MONTHS} className={cell} style={area('overdue', grid)} />
          <StatusCountCard variant="expiring" items={items} windowMonths={EXPIRING_WINDOW_MONTHS} className={cell} style={area('expiring', grid)} />
        </div>

        <RestHoursCard className={cell} style={area('rest', grid)} />

        {ready ? (
          <ContractCard
            className={cell}
            style={area('contract', grid)}
            assignment={ready.assignment}
            ship={ready.ship}
            today={shipToday}
            language={language}
            onOpenShip={goShip}
          />
        ) : data.state === 'error' ? (
          <LoadErrorCard testId="home-contract-error" title={t('contract.title')} className={cell} style={area('contract', grid)} onRetry={reload} />
        ) : (
          <CardSkeleton className={cell} style={area('contract', grid)} rows={4} />
        )}

        <BackupCard
          className={cell}
          style={area('backup', grid)}
          last={lastBackup}
          nowIso={nowIso}
          time={settings.time}
          language={language}
          backingUp={backingUp}
          onBackup={() => void backUpNow()}
          showReminder={showReminder}
          onReminderDone={() => void reminderDone()}
          onReminderLater={reminderLater}
        />

        <QuickActions
          className={cn(fit && 'min-h-0')}
          style={area('quick', grid)}
          backingUp={backingUp}
          onBackup={() => void backUpNow()}
          onShip={goShip}
          onSettings={goSettings}
        />
      </div>
    </div>
  )
}

/** A card whose data could not be read: its title, the error and Retry (no endless skeleton). */
function LoadErrorCard({ title, testId, className, style, onRetry }: { title: string; testId: string; className?: string; style?: CSSProperties; onRetry: () => void }) {
  const { t } = useTranslation('home')
  return (
    <Card as="section" data-testid={testId} className={cn('flex flex-col gap-3', className)} style={style}>
      <CardHeader>
        <CardTitle as="h2">{title}</CardTitle>
      </CardHeader>
      <InlineNotice
        kind="error"
        action={
          <Button variant="ghost" leadingIcon={RotateCcw} onClick={onRetry}>
            {t('retry')}
          </Button>
        }
      >
        {t('loadError')}
      </InlineNotice>
    </Card>
  )
}

function CardSkeleton({ className, style, rows }: { className?: string; style?: CSSProperties; rows: number }) {
  return (
    <Card className={cn('flex flex-col gap-3', className)} style={style} aria-hidden>
      <Skeleton width="40%" height={28} />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={i === 0 ? 40 : 16} width={i === 0 ? '60%' : '90%'} />
      ))}
    </Card>
  )
}
