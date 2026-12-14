import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useSettings } from '@/app/providers'
import { useShellStore } from '@/app/shellStore'
import { createBackupService, shouldShowReminder } from '@/data/backup'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, Card, CardHeader, CardTitle, InlineNotice, PageContainer, Skeleton, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { RotateCcw } from '@/design/icons'
import { todayYmd } from '@/lib/dates'
import { useWindowClass } from '@/lib/layout'

import { BackupCard } from './cards/BackupCard'
import { ComingSoonCard } from './cards/ComingSoonCard'
import { ContractCard } from './cards/ContractCard'
import { StatusCountCard } from './cards/StatusCountCard'
import { TodayCard } from './cards/TodayCard'
import { AREA_STYLE, EXPIRING_WINDOW_MONTHS, GRID_STYLE, chooseLayout, tileRows, type DashboardArea } from './layout'
import { useDashboardItems } from './statusProvider'
import { useMinuteClock } from './useClock'
import { useDashboardData, useLastBackup } from './useDashboardData'

function useContainerSize(ref: RefObject<HTMLElement | null>): {
  width: number
  height: number
} {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const host = ref.current?.closest('main') ?? ref.current?.parentElement
    if (!host) return
    const read = (): void =>
      setSize((prev) => (prev.width === host.clientWidth && prev.height === host.clientHeight ? prev : { width: host.clientWidth, height: host.clientHeight }))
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

/** Where "Add your first document" goes when nothing is tracked yet. */
const ADD_DOCUMENT_HREF = '/me/certificates/new'
/** Where "Add ship equipment" goes when nothing is tracked yet (the ship register's add route). */
const ADD_EQUIPMENT_HREF = '/ship/equipment/new'

/** The Dashboard (Home tab). Order: what has data first, later-phase features last. */
export default function DashboardScreen() {
  const { t, i18n } = useTranslation('home')
  const db = useDb()
  const { settings, patchSetting } = useSettings()
  const navigate = useNavigate()
  const windowClass = useWindowClass()
  const rootRef = useRef<HTMLDivElement>(null)
  const size = useContainerSize(rootRef)
  const { layout } = chooseLayout(windowClass, size.width, size.height)
  const grid = layout !== 'stack'
  const area = (name: DashboardArea): CSSProperties | undefined => (grid ? AREA_STYLE[name] : undefined)

  // Once a minute is enough for the date, the backup age and the reminder; the live clocks
  // tick inside TodayCard so the rest of Home does not re-render with them.
  const now = useMinuteClock()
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
  // Stable handlers keep the memoised cards from re-rendering on every minute tick.
  const backUpNow = useCallback((): void => {
    const run = async (): Promise<void> => {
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
        toast({
          message: t('backup.failed'),
          kind: 'error',
          action: { label: t('retry'), onAction: () => void run() },
        })
      } finally {
        busyRef.current = false
        setBackingUp(false)
        reloadBackup()
      }
    }
    void run()
  }, [db, t, reloadBackup])

  const reminderDone = useCallback(async (): Promise<void> => {
    setReminderHidden(true)
    useShellStore.getState().setBackupReminder(false)
    try {
      await patchSetting('backup', {
        lastReminderAt: new Date().toISOString(),
      })
      void haptics.success()
    } catch (err) {
      reportError(err, { source: 'home.reminder' })
      void haptics.error()
      toast({ message: t('backup.reminderSaveFailed'), kind: 'error' })
    }
  }, [patchSetting, t, setReminderHidden])
  const onReminderDone = useCallback(() => void reminderDone(), [reminderDone])

  const reminderLater = useCallback((): void => {
    setReminderHidden(true)
    useShellStore.getState().setBackupReminder(false)
  }, [setReminderHidden])

  const goShip = useCallback(() => void navigate('/ship'), [navigate])
  const addLinks = useMemo(
    () => [
      { href: ADD_DOCUMENT_HREF, label: t('items.addFirst'), testId: 'home-add-document' },
      { href: ADD_EQUIPMENT_HREF, label: t('items.addEquipment'), testId: 'home-add-equipment' },
    ],
    [t],
  )

  const ready = data.state === 'ready' ? data.data : null

  return (
    <PageContainer ref={rootRef} variant="dashboard" data-testid="dashboard" data-layout={layout}>
      <div data-testid="dashboard-grid" className={cn(grid ? 'grid gap-4 medium:gap-5' : 'flex flex-col gap-4')} style={grid ? GRID_STYLE[layout] : undefined}>
        {ready ? (
          <TodayCard
            style={area('today')}
            time={settings.time}
            schedule={ready.schedule}
            hasContract={ready.assignment !== null}
            language={language}
            onSetWatch={goShip}
            large={size.width >= 1000}
            showStrip={grid}
          />
        ) : data.state === 'error' ? (
          <LoadErrorCard testId="home-today-error" title={t('today.title')} style={area('today')} onRetry={reload} />
        ) : (
          <CardSkeleton style={area('today')} rows={3} />
        )}

        {ready ? (
          <ContractCard style={area('contract')} assignment={ready.assignment} ship={ready.ship} today={shipToday} language={language} onOpenShip={goShip} />
        ) : data.state === 'error' ? (
          <LoadErrorCard testId="home-contract-error" title={t('contract.title')} style={area('contract')} onRetry={reload} />
        ) : (
          <CardSkeleton style={area('contract')} rows={4} />
        )}

        {/* Phone: one column (side by side, names wrapped one word per line under the placards). */}
        <StatusCountCard
          variant="overdue"
          items={items}
          windowMonths={EXPIRING_WINDOW_MONTHS}
          maxRows={tileRows(layout)}
          addLinks={addLinks}
          style={area('overdue')}
        />
        <StatusCountCard variant="expiring" items={items} windowMonths={EXPIRING_WINDOW_MONTHS} maxRows={tileRows(layout)} style={area('expiring')} />

        <BackupCard
          style={area('backup')}
          last={lastBackup}
          nowIso={nowIso}
          time={settings.time}
          language={language}
          backingUp={backingUp}
          onBackup={backUpNow}
          showReminder={showReminder}
          onReminderDone={onReminderDone}
          onReminderLater={reminderLater}
        />

        <ComingSoonCard style={area('later')} />
      </div>
    </PageContainer>
  )
}

/** A card whose data could not be read: its title, the error and Retry (no endless skeleton). */
function LoadErrorCard({
  title,
  testId,
  className,
  style,
  onRetry,
}: {
  title: string
  testId: string
  className?: string
  style?: CSSProperties
  onRetry: () => void
}) {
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
