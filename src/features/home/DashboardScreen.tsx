import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useSettings } from '@/app/providers'
import { usePageTitle } from '@/app/shell/pageTitleContext'
import { useShellStore } from '@/app/shellStore'
import { createBackupService, shouldShowReminder } from '@/data/backup'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, Card, CardHeader, CardTitle, Figures, InlineNotice, PageContainer, Skeleton, toast } from '@/design/components'
import { RotateCcw } from '@/design/icons'
import { REDUCED_MOTION_QUERY } from '@/design/motionTier'
import { jobsDueOn } from '@/domain/jobOrders'
import { formatYmd, todayYmd } from '@/lib/dates'
import { useWindowClass } from '@/lib/layout'

import { ATTENTION_TITLE_ID, AttentionCard } from './cards/AttentionCard'
import { BackupCard } from './cards/BackupCard'
import { ContractCard } from './cards/ContractCard'
import { RestCard } from './cards/RestCard'
import { StatTiles } from './cards/StatTiles'
import { StudyCard } from './cards/StudyCard'
import { TodayCard } from './cards/TodayCard'
import { minuteOfDay } from './dashboard'
import { EXPIRING_WINDOW_MONTHS, attentionRows, chooseLayout } from './layout'
import { useDashboardItems } from './statusProvider'
import { useMinuteClock } from './useClock'
import { useDashboardData, useLastBackup } from './useDashboardData'

/** Width of the scroll area Home sits in (the sidebar changes it, so the window class alone is not enough). */
function useContainerWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const host = ref.current?.closest('main') ?? ref.current?.parentElement
    if (!host) return
    const read = (): void => setWidth(host.clientWidth)
    read()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', read)
      return () => window.removeEventListener('resize', read)
    }
    const observer = new ResizeObserver(read)
    observer.observe(host)
    return () => observer.disconnect()
  }, [ref])
  return width
}

/** Where "Add your first document" goes when nothing is tracked yet. */
const ADD_DOCUMENT_HREF = '/me/certificates/new'

/** Home: a greeting, the blue contract card, three figures, today, what needs action, the backup. */
export default function DashboardScreen() {
  const { t, i18n } = useTranslation('home')
  const db = useDb()
  const { settings, patchSetting } = useSettings()
  const navigate = useNavigate()
  const windowClass = useWindowClass()
  const rootRef = useRef<HTMLDivElement>(null)
  const width = useContainerWidth(rootRef)
  const layout = chooseLayout(windowClass, width)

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
  const goPlanner = useCallback(() => void navigate('/planner'), [navigate])
  const showAttention = useCallback((): void => {
    const title = document.getElementById(ATTENTION_TITLE_ID)
    // Android "Remove animations" gets an instant jump.
    title?.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.(REDUCED_MOTION_QUERY).matches ? 'auto' : 'smooth' })
    title?.focus({ preventScroll: true })
  }, [])
  const addLinks = useMemo(() => [{ href: ADD_DOCUMENT_HREF, label: t('items.addFirst'), testId: 'home-add-document' }], [t])

  const ready = data.state === 'ready' ? data.data : null
  const jobsToday = ready ? jobsDueOn(ready.jobs, shipToday, now, settings.time.zoneOffsetMinutes).filter((j) => j.health !== 'done').length : null

  // The app-bar title greets by the ship's clock: morning to 12:00, afternoon to 18:00, then evening.
  const minute = minuteOfDay(now, settings.time.zoneOffsetMinutes)
  const greeting = t(`greeting.${minute >= 240 && minute < 720 ? 'morning' : minute >= 720 && minute < 1080 ? 'afternoon' : 'evening'}`)
  const rank = ready?.assignment?.rank || ready?.person?.rank
  usePageTitle(rank ? t('greeting.withRank', { greeting, rank }) : greeting, { when: 'always' })

  const contract = ready ? (
    <ContractCard assignment={ready.assignment} ship={ready.ship} today={shipToday} language={language} onOpenShip={goShip} />
  ) : data.state === 'error' ? (
    <LoadErrorCard testId="home-contract-error" title={t('contract.title')} onRetry={reload} />
  ) : (
    <Skeleton height={260} className="rounded-card" />
  )
  const tiles = <StatTiles items={items} jobsToday={jobsToday} onOpenAttention={showAttention} onOpenPlanner={goPlanner} />
  const todayCard = ready ? (
    <TodayCard time={settings.time} schedule={ready.schedule} jobs={ready.jobs} hasContract={ready.assignment !== null} onSetWatch={goShip} showStrip={windowClass !== 'compact'} />
  ) : data.state === 'error' ? (
    <LoadErrorCard testId="home-today-error" title={t('today.title')} onRetry={reload} />
  ) : (
    <CardSkeleton rows={3} />
  )
  const attention = <AttentionCard items={items} windowMonths={EXPIRING_WINDOW_MONTHS} maxRows={attentionRows(windowClass)} addLinks={addLinks} />
  const backup = (
    <BackupCard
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
  )
  const column = 'flex min-w-0 flex-col gap-4 medium:gap-5'

  return (
    <PageContainer ref={rootRef} variant="dashboard" padY={false} className="pb-10" data-testid="dashboard" data-layout={layout}>
      <p className="-mt-1 mb-4 text-body text-text-muted" data-testid="home-date">
        <Figures text={longDate(shipToday, language)} />
      </p>
      {layout === 'split' ? (
        <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start gap-5">
          <div className={column}>
            {contract}
            {todayCard}
          </div>
          <div className={column}>
            {tiles}
            {attention}
            <RestCard />
            <StudyCard />
            {backup}
          </div>
        </div>
      ) : (
        <div className={column}>
          {contract}
          {tiles}
          {todayCard}
          {attention}
          <RestCard />
          <StudyCard />
          {backup}
        </div>
      )}
    </PageContainer>
  )
}

/** "Thursday, 24 Dec 2026": the ship's date with its weekday. */
function longDate(ymd: string, language: string): string {
  const weekday = new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${ymd}T00:00:00Z`))
  return `${weekday}, ${formatYmd(ymd, language)}`
}

/** A card whose data could not be read: its title, the error and Retry (no endless skeleton). */
function LoadErrorCard({
  title,
  testId,
  onRetry,
}: {
  title: string
  testId: string
  onRetry: () => void
}) {
  const { t } = useTranslation('home')
  return (
    <Card as="section" data-testid={testId} className="flex flex-col gap-3">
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

function CardSkeleton({ rows }: { rows: number }) {
  return (
    <Card className="flex flex-col gap-3" aria-hidden>
      <Skeleton width="40%" height={28} />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={i === 0 ? 40 : 16} width={i === 0 ? '60%' : '90%'} />
      ))}
    </Card>
  )
}
