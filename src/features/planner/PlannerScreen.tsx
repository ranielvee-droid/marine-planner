import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useMatch, useNavigate, useParams, useSearchParams } from 'react-router'

import { useDb, useSettings } from '@/app/providers'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { focusDetailHeading, usePanelCapacity } from '@/app/shell/panels'
import { reportError } from '@/data/platform/errorReporting'
import { getJobOrder } from '@/data/repositories/jobOrders'
import { Button, Card, EmptyState, IconButton, InlineNotice, PageContainer, Segmented, Skeleton, useToastStore } from '@/design/components'
import { cn } from '@/design/cn'
import { ArrowLeft, ClipboardList, Plus, RotateCcw } from '@/design/icons'
import { buildAgenda, dayMarks, jobOrderHealth, localParts, shipDateAt } from '@/domain/jobOrders'
import type { JobOrder } from '@/domain/types'
import { EXTENDED_FAB_QUERY, useMediaQuery } from '@/features/certificates/layoutHooks'
import { SIDEBAR_FULL, useMinHeight, useMinWidth } from '@/lib/layout'
import { RestLink } from '@/features/rest/RestLink'
import { sortBlocks } from '@/features/home/dashboard'
import { useMinuteClock } from '@/features/home/useClock'

import { AgendaView } from './AgendaView'
import { CalendarNav } from './CalendarNav'
import { JobOrderDetail } from './JobOrderDetail'
import { NEW_JOB_PATH, PLANNER_BASE, PLANNER_VIEWS, agendaDays, isPlannerView, jobPath, selectedDateFrom, stepCalendar, withParams, type PlannerView } from './model'
import { NewJobOrder } from './NewJobOrder'
import { usePlannerData } from './usePlannerData'

export interface PlannerScreenProps {
  /** Autosave debounce for the detail fields (tests pass 0). */
  autosaveDelay?: number
}

const PORTRAIT_QUERY = '(orientation: portrait)'
/** `?open=` targets for deep links and screenshots: the first job of that kind opens. */
const OPEN_TARGETS = ['overdue', 'in_progress', 'done', 'next'] as const

/**
 * The Planner tab: the duty calendar. Job orders by their due time, with the watches of the watch
 * schedule, on the ship's clock (settings.time.zoneOffsetMinutes).
 *
 * - Phone: the view switch, the week strip (or month grid), the agenda, and the Add FAB; a job order is
 *   its own screen (`/planner/jobs/:id`, Back returns).
 * - Small tablets and phone landscape: one pane like the phone, the job pushed over the calendar with its own
 *   Back (the app bar shows Back only on phones).
 * - Tablet landscape under 1400 dp: the calendar on the left, the agenda on the right; a job order takes the
 *   agenda's place, with its own Back.
 * - Tablet portrait (three panels' width, taller than wide): calendar on top and agenda below, the job beside.
 * - Tablet landscape from 1400 dp: the calendar on the left, the selected day's (or week's) agenda in the
 *   middle and the job order's detail or the new-job form on the right.
 */
export default function PlannerScreen({ autosaveDelay }: PlannerScreenProps = {}) {
  const { t } = useTranslation('planner')
  const db = useDb()
  const { settings, patchSetting } = useSettings()
  const navigate = useNavigate()
  const location = useLocation()
  const { jobId } = useParams()
  const isNew = useMatch(NEW_JOB_PATH) !== null
  const [searchParams] = useSearchParams()
  const capacity = usePanelCapacity()
  const portrait = useMediaQuery(PORTRAIT_QUERY)
  const wideEnough = useMinWidth(SIDEBAR_FULL.width)
  const tallEnough = useMinHeight(SIDEBAR_FULL.height)
  const roomy = wideEnough && tallEnough
  const nowMs = useMinuteClock()
  const offset = settings.time.zoneOffsetMinutes
  const today = shipDateAt(nowMs, offset)
  const selected = selectedDateFrom(searchParams, today)
  const urlView = searchParams.get('view')
  const view: PlannerView = isPlannerView(urlView) ? urlView : settings.planner.view
  const showDone = settings.planner.showDone
  const { load, reload, upsert, remove } = usePlannerData()
  const data = load.state === 'ready' ? load.data : null
  const jobs = useMemo(() => data?.jobs ?? [], [data])
  const search = location.search

  // A job outside the calendar's scope (another contract's, opened from a notification): read it alone.
  const inList = jobId ? (jobs.find((j) => j.id === jobId) ?? null) : null
  const [extra, setExtra] = useState<{ id: string; job: JobOrder | null } | null>(null)
  useEffect(() => {
    if (!jobId || isNew || load.state !== 'ready' || inList) return
    let alive = true
    getJobOrder(db, jobId)
      .then((job) => {
        if (alive) setExtra({ id: jobId, job })
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'planner.get' })
        if (alive) setExtra({ id: jobId, job: null })
      })
    return () => {
      alive = false
    }
  }, [db, jobId, isNew, load.state, inList])
  const selectedJob = isNew || !jobId ? null : (inList ?? (extra?.id === jobId ? extra.job : null))
  const missing = Boolean(jobId && !isNew && load.state === 'ready' && !inList && extra?.id === jobId && extra.job === null)

  // `?open=overdue|in_progress|done|next` opens the first such job (screenshots, deep links).
  const openTarget = searchParams.get('open')
  useEffect(() => {
    if (!openTarget || jobId || isNew || load.state !== 'ready') return
    const pick = (OPEN_TARGETS as readonly string[]).includes(openTarget)
      ? jobs.find((j) => {
          const health = jobOrderHealth(j, nowMs)
          if (openTarget === 'overdue') return health === 'overdue'
          if (openTarget === 'done') return health === 'done'
          if (openTarget === 'in_progress') return j.status === 'in_progress' && health !== 'overdue'
          return health === 'open' || health === 'due_soon'
        })
      : undefined
    const params = new URLSearchParams(location.search)
    params.delete('open')
    if (pick) params.set('date', localParts(pick.due, offset).date)
    const qs = params.toString()
    void navigate(`${pick ? jobPath(pick.id) : PLANNER_BASE}${qs ? `?${qs}` : ''}`, { replace: true })
  }, [openTarget, jobId, isNew, load.state, jobs, nowMs, offset, location.search, navigate])

  const go = useCallback((path: string, replace = false) => void navigate(`${path}${search}`, { replace }), [navigate, search])
  const selectDay = useCallback((day: string) => void navigate({ pathname: location.pathname, search: withParams(location.search, { date: day }) }, { replace: true }), [navigate, location.pathname, location.search])
  const setView = useCallback(
    (next: PlannerView) => {
      // The URL's ?view= (deep links) gives way to the choice, which is remembered.
      if (searchParams.has('view')) void navigate({ pathname: location.pathname, search: withParams(location.search, { view: null }) }, { replace: true })
      patchSetting('planner', { view: next }).catch((err: unknown) => reportError(err, { source: 'planner.view' }))
    },
    [navigate, location.pathname, location.search, searchParams, patchSetting],
  )
  const setShowDone = useCallback(
    (next: boolean) => void patchSetting('planner', { showDone: next }).catch((err: unknown) => reportError(err, { source: 'planner.showDone' })),
    [patchSetting],
  )
  // What the officer last opened here. With three panels the job sits in the tool panel, which PanelLayout
  // does not focus: its heading takes focus here, so a DeX keyboard lands in the job (craft rules F3).
  const openedKey = useRef<string | null>(null)
  // Side by side (three panels' width), opening another job replaces the one shown; in one pane it is a
  // screen of its own behind Back.
  const sideBySide = capacity === 3
  const openJob = useCallback(
    (id: string) => {
      openedKey.current = id
      go(jobPath(id), sideBySide && Boolean(jobId || isNew))
    },
    [go, sideBySide, jobId, isNew],
  )
  const addJob = useCallback(() => {
    openedKey.current = 'new'
    go(NEW_JOB_PATH, sideBySide && Boolean(jobId || isNew))
  }, [go, sideBySide, jobId, isNew])
  const backToCalendar = useCallback(() => (window.history.length <= 1 ? go(PLANNER_BASE, true) : void navigate(-1)), [go, navigate])
  const shownKey = isNew ? 'new' : (jobId ?? null)
  const ready = load.state === 'ready'
  useEffect(() => {
    if (!ready || capacity !== 3 || openedKey.current === null || openedKey.current !== shownKey) return
    openedKey.current = null
    const frame = requestAnimationFrame(() => focusDetailHeading(document.querySelector<HTMLElement>('[data-panel="tool"]')))
    return () => cancelAnimationFrame(frame)
  }, [ready, capacity, shownKey])

  const blocks = useMemo(() => (data?.schedule && data.schedule.pattern !== 'none' ? sortBlocks(data.schedule.blocks) : []), [data])
  const days = useMemo(() => agendaDays(view, selected), [view, selected])
  const agenda = useMemo(() => buildAgenda({ days, jobs, blocks, nowMs, offsetMinutes: offset, showDone }), [days, jobs, blocks, nowMs, offset, showDone])
  const doneCount = useMemo(() => jobs.filter((j) => j.status === 'done' && days.includes(localParts(j.due, offset).date)).length, [jobs, days, offset])
  const marks = useMemo(() => dayMarks(jobs, nowMs, offset), [jobs, nowMs, offset])

  if (load.state === 'loading') return <PlannerSkeleton />
  if (load.state === 'error') {
    return (
      <PageContainer>
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={reload}>
              {t('screen.retry')}
            </Button>
          }
        >
          {t('screen.loadError')}
        </InlineNotice>
      </PageContainer>
    )
  }
  const person = load.data.person
  if (!person) {
    return (
      <PageContainer data-testid="planner-no-person">
        <EmptyState
          icon={ClipboardList}
          title={t('screen.noPersonTitle')}
          body={t('screen.noPersonBody')}
          action={
            <Button variant="primary" onClick={() => void navigate('/onboarding')}>
              {t('screen.noPersonAction')}
            </Button>
          }
        />
      </PageContainer>
    )
  }

  const phone = capacity === 1
  const landscape3 = capacity === 3 && !portrait
  const twoUp = capacity === 2 && !portrait && roomy
  const shape = view === 'month' ? 'month' : 'week'
  const shipId = load.data.ship?.id ?? null
  const changeWatches = (): void => void navigate(shipId ? `/ship/${encodeURIComponent(shipId)}` : '/ship')
  const selectedId = sideBySide ? (selectedJob?.id ?? null) : null

  const viewOptions = PLANNER_VIEWS.map((v) => ({ value: v, label: t(`views.${v}`) }))
  const controls = (
    <div className="flex flex-col items-start gap-3" data-testid="planner-controls">
      {phone || jobs.length === 0 ? null : (
        <Button variant="primary" leadingIcon={Plus} onClick={addJob} data-testid="planner-add">
          {t('add')}
        </Button>
      )}
      {/* One control looks one way (craft rule E11): the Segmented at every width. */}
      <div className="w-full max-w-md" data-testid="planner-view">
        <Segmented<PlannerView> label={t('views.label')} options={viewOptions} value={view} onChange={setView} fullWidth />
      </div>
    </div>
  )
  const calendar = <CalendarNav shape={shape} view={view} selected={selected} today={today} marks={marks} onSelect={selectDay} onPage={(dir) => selectDay(stepCalendar(view, selected, dir))} />
  const agendaView = (
    <AgendaView
      view={view}
      agenda={agenda}
      blocks={blocks}
      schedulePattern={load.data.schedule?.pattern ?? null}
      nowMs={nowMs}
      offsetMinutes={offset}
      selectedId={selectedId}
      doneCount={doneCount}
      showDone={showDone}
      onShowDone={setShowDone}
      onOpen={openJob}
      chevrons={!sideBySide}
      stickyHeadings={capacity === 3 || twoUp}
      empty={jobs.length === 0}
      onAdd={addJob}
      onChangeWatches={changeWatches}
    />
  )

  let detail: ReactNode = undefined
  if (isNew) {
    detail = (
      <NewJobOrder
        key={`new-${selected}`}
        personId={person.id}
        assignmentId={load.data.assignment?.id ?? null}
        initialDate={selected}
        today={today}
        offsetMinutes={offset}
        givenBySuggestions={load.data.givenBy}
        onCreated={(job) => {
          upsert(job)
          void navigate(`${jobPath(job.id)}${withParams(search, { date: localParts(job.due, offset).date })}`, { replace: true })
        }}
        onCancel={() => (sideBySide ? go(PLANNER_BASE, true) : backToCalendar())}
      />
    )
  } else if (selectedJob) {
    detail = (
      <JobOrderDetail
        key={selectedJob.id}
        job={selectedJob}
        nowMs={nowMs}
        today={today}
        offsetMinutes={offset}
        givenBySuggestions={load.data.givenBy}
        autosaveDelay={autosaveDelay}
        onSaved={(job) => {
          if (inList) upsert(job)
          else setExtra({ id: job.id, job })
        }}
        onDeleted={(job) => {
          remove(job.id)
          go(PLANNER_BASE, true)
        }}
      />
    )
  } else if (missing) {
    detail = (
      <PageContainer className="flex flex-col gap-3" data-testid="planner-job-missing">
        <h2 className="visually-hidden" data-detail-heading>
          {t('screen.notFoundTitle')}
        </h2>
        <InlineNotice kind="info">{t('screen.notFound')}</InlineNotice>
        <div>
          <Button variant="tonal" leadingIcon={ArrowLeft} onClick={() => go(PLANNER_BASE, true)}>
            {t('screen.backToCalendar')}
          </Button>
        </div>
      </PageContainer>
    )
  } else if (jobId) {
    detail = <DetailSkeleton />
  } else if (sideBySide) {
    detail = (
      <PageContainer className="flex min-h-full items-center" data-testid="planner-choose">
        {jobs.length > 0 ? (
          <EmptyState icon={ClipboardList} title={t('screen.chooseTitle')} body={t('screen.chooseBody')} />
        ) : (
          <EmptyState icon={ClipboardList} title={t('screen.detailEmptyTitle')} body={t('screen.detailEmptyBody')} />
        )}
      </PageContainer>
    )
  }

  const main = (
    // The empty agenda's "Add your first job order" is the one primary until a job exists: no FAB beside it.
    <MainColumn phone={phone} onAdd={addJob} showFab={phone && !jobId && !isNew && jobs.length > 0}>
      {controls}
      {calendar}
      <RestLink />
      {agendaView}
    </MainColumn>
  )

  const calendarPanel = (
    <PageContainer variant="dashboard" className="flex flex-col gap-5" data-testid="planner-calendar-panel">
      {controls}
      {calendar}
      <RestLink />
    </PageContainer>
  )
  const agendaPanel = (
    <PageContainer variant="dashboard" className="flex max-w-5xl flex-col gap-5" data-testid="planner-agenda-panel">
      {agendaView}
    </PageContainer>
  )
  const detailWithBack =
    detail != null && !phone && !missing ? (
      <>
        <PageContainer padY={false} className="pt-3" data-testid="planner-back">
          <Button variant="ghost" leadingIcon={ArrowLeft} onClick={backToCalendar} flush>
            {t('screen.backToCalendar')}
          </Button>
        </PageContainer>
        {detail}
      </>
    ) : (
      detail
    )

  let layout: ReactNode
  if (landscape3) {
    layout = (
      <PanelLayout
        list={calendarPanel}
        detail={agendaPanel}
        // No detailKey: PanelLayout's reveal and focus belong to its detail slot, which holds the agenda here.
        tool={detail}
      />
    )
  } else if (capacity === 3) {
    layout = <PanelLayout detail={main} tool={detail} />
  } else if (twoUp) {
    layout = <PanelLayout list={calendarPanel} detail={jobId || isNew ? detailWithBack : agendaPanel} detailKey={shownKey ?? 'agenda'} focusDetailOnChange />
  } else {
    // Phones and small tablets: one pane, the job pushed over the calendar like a screen of its own. The app
    // bar shows Back only on phones, so tablets get their own.
    const pushed = jobId || isNew ? 'detail' : 'list'
    layout = (
      <PanelLayout
        panels={1}
        list={main}
        detail={detailWithBack}
        compactPanel={pushed}
      />
    )
  }

  return (
    <div className="contents" data-testid="planner" data-panels={capacity} data-layout={landscape3 ? 'landscape' : twoUp ? 'two' : capacity === 3 ? 'portrait' : phone ? 'phone' : 'single'}>
      {layout}
    </div>
  )
}

/** Calendar and agenda in one column; on a phone the Add FAB floats above the bottom bar. */
function MainColumn({ phone, showFab, onAdd, children }: { phone: boolean; showFab: boolean; onAdd: () => void; children: ReactNode }) {
  const { t } = useTranslation('planner')
  const rootRef = useRef<HTMLDivElement>(null)
  const roomForExtended = useMediaQuery(EXTENDED_FAB_QUERY)
  // A snackbar sits where the FAB is (16 above the bar): the FAB steps aside while one shows.
  const toastShowing = useToastStore((s) => s.toasts.length > 0)
  return (
    <div ref={rootRef} className="relative flex min-h-full flex-col" data-testid="planner-main">
      {/* Phone: the agenda ends 88 dp above the bottom bar so the last row scrolls clear of the FAB. */}
      <PageContainer variant="dashboard" className={cn('flex flex-col gap-5', phone && 'pb-22')}>
        {children}
      </PageContainer>
      {showFab ? (
        <div
          className={cn(
            'fixed right-[calc(var(--spacing)*4+var(--safe-right))] bottom-[calc(var(--spacing)*25+var(--safe-bottom))] z-30 transition-[translate,opacity] duration-(--duration-2) ease-out motion-reduce:transition-none',
            toastShowing && 'pointer-events-none translate-y-[calc(100%+var(--spacing)*24)] opacity-0',
          )}
          aria-hidden={toastShowing || undefined}
          data-fab={toastShowing ? 'hidden' : roomForExtended ? 'extended' : 'icon'}
        >
          {roomForExtended ? (
            <Button variant="primary" size="lg" leadingIcon={Plus} onClick={onAdd} tabIndex={toastShowing ? -1 : undefined} className="rounded-fab" data-testid="planner-add">
              {t('add')}
            </Button>
          ) : (
            <IconButton icon={Plus} variant="filled" size="lg" label={t('add')} onClick={onAdd} tabIndex={toastShowing ? -1 : undefined} className="rounded-fab" data-testid="planner-add" />
          )}
        </div>
      ) : null}
    </div>
  )
}

function PlannerSkeleton() {
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" aria-hidden data-testid="planner-loading">
      <Skeleton height={48} />
      <Skeleton height={88} />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} height={64} />
      ))}
    </PageContainer>
  )
}

function DetailSkeleton() {
  return (
    <PageContainer className="flex flex-col gap-4" aria-hidden>
      <Skeleton width="40%" height={32} />
      <Card className="flex flex-col gap-3">
        <Skeleton height={32} width="30%" />
        <Skeleton height={48} />
      </Card>
    </PageContainer>
  )
}
