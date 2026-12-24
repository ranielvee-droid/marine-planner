import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { useSettings } from '@/app/providers'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, EmptyState, InlineNotice, PageContainer, Skeleton, toast } from '@/design/components'
import { BedDouble, RotateCcw } from '@/design/icons'
import { shipDateAt } from '@/domain/jobOrders'
import type { RestDay } from '@/domain/types'
import { isValidYmd } from '@/domain/ymd'
import { useMinuteClock } from '@/features/home/useClock'

import { REST_BASE, clockFrom, dayPath, defaultOffset, fillableDays, isMonth, monthOf, monthRange, monthRows, monthSummary, planOf, restNow, stepMonth, watchWork, type RestRow } from './model'
import { RestDayPanel } from './RestDayPanel'
import { RestExportSheet } from './RestExportSheet'
import { RestHero } from './RestHero'
import { RestMonth } from './RestMonth'
import { useRestData } from './useRestData'

export interface RestScreenProps {
  /** Autosave debounce for the remarks (tests pass 0). */
  autosaveDelay?: number
}

/**
 * Rest hours (`/planner/rest`, `/planner/rest/:day`): how long the officer may work on, the month's record, and
 * the day being marked. Phone: the month, then a day behind Back. From 800 dp: the month beside the day.
 */
export default function RestScreen({ autosaveDelay }: RestScreenProps = {}) {
  const { t } = useTranslation('rest')
  const navigate = useNavigate()
  const { settings } = useSettings()
  const { day: param } = useParams()
  const [search] = useSearchParams()
  const capacity = usePanelCapacity()
  const nowMs = useMinuteClock()
  const now = Math.floor(nowMs / 60_000)
  const offset = settings.time.zoneOffsetMinutes
  const today = shipDateAt(nowMs, offset)
  const openDay = param && isValidYmd(param) ? param : null
  const urlMonth = search.get('month')
  const month = openDay ? monthOf(openDay) : isMonth(urlMonth) ? urlMonth : monthOf(today)
  const range = useMemo(() => monthRange(month), [month])
  const api = useRestData(range.from, range.to)
  const { load } = api
  const [exportOpen, setExportOpen] = useState(false)

  const data = load.state === 'ready' ? load.data : null
  const plan = useMemo(() => planOf(data?.schedule ?? null, offset), [data?.schedule, offset])
  const rows = useMemo(() => (data ? monthRows({ month, days: data.days, now, today, offsetMinutes: offset, plan }) : []), [data, month, now, today, offset, plan])
  const since = data?.assignment?.signOnDate ?? null
  const phone = capacity === 1

  const go = useCallback((day: string, clock?: number | null, replace = false) => void navigate(dayPath(day, clock), { replace }), [navigate])
  // An address that is no date (an old link) shows the month.
  useEffect(() => {
    if (param && !openDay) void navigate(REST_BASE, { replace: true })
  }, [param, openDay, navigate])

  if (load.state === 'loading') return <RestSkeleton />
  if (load.state === 'error' || !data) {
    return (
      <PageContainer>
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={api.reload}>
              {t('screen.retry')}
            </Button>
          }
        >
          {t('screen.loadError')}
        </InlineNotice>
      </PageContainer>
    )
  }
  if (!data.person) {
    return (
      <PageContainer data-testid="rest-no-person">
        <EmptyState
          icon={BedDouble}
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

  const clock = clockFrom(search)
  // Beside the month a day is always open: today, or the latest day of another month.
  const latest = rows.find((r) => r.day <= today) ?? rows[rows.length - 1]
  const shown = openDay ? { day: openDay, clock } : phone ? null : { day: latest?.day ?? today, clock: latest?.clock ?? null }
  const selected = shown ? (rows.find((r) => r.day === shown.day && (shown.clock === null || r.clock === null || r.clock === shown.clock)) ?? null) : null

  const open = (row: RestRow): void => go(row.day, row.clock, !phone)
  const toFill = fillableDays(rows, since)
  const watches = watchWork(data.schedule)
  const fill = async (): Promise<void> => {
    if (!watches) return
    try {
      const saved = await api.fill(toFill.map((r) => ({ day: r.day, offsetMinutes: r.clock ?? defaultOffset(r.day, data.days, today, offset), work: watches })))
      void haptics.success()
      toast({
        message: t('fill.done', { count: saved.length }),
        kind: 'success',
        action: { label: t('day.undo'), onAction: () => void Promise.all(saved.map((d) => api.remove(d.id))).catch((err: unknown) => reportError(err, { source: 'rest.undoFill' })) },
      })
    } catch (err) {
      reportError(err, { source: 'rest.fill' })
      void haptics.error()
      toast({ message: t('day.saveFailed'), kind: 'error' })
    }
  }
  const confirmed = (day: RestDay): void => {
    const next = rows.findLast((r) => r.toConfirm && r.checked?.source.id !== day.id)
    if (next) go(next.day, next.clock, true)
    else if (phone) void navigate(-1)
  }

  const status = restNow(data.days, now, plan)
  const current = month === monthOf(today)
  const hero = current ? (
    <RestHero
      status={status}
      now={now}
      offsetMinutes={offset}
      action={
        <Button variant="on-hero" onClick={() => (watches && toFill.length > 0 ? void fill() : go(today, null, !phone))} data-testid="rest-hero-action">
          {watches && toFill.length > 0 ? t('fill.action') : t('hero.recordToday')}
        </Button>
      }
    />
  ) : null
  // The hero offers the same fill while the last day is open: one place at a time.
  const heroFills = current && status.stop.state === 'unknown' && watches !== null && toFill.length > 0

  const list: ReactNode = (
    <PageContainer variant="dashboard">
      <RestMonth
        month={month}
        rows={rows}
        summary={monthSummary(rows, since)}
        since={since}
        today={today}
        plan={plan}
        selectedKey={phone ? null : (selected?.key ?? null)}
        chevrons={phone}
        hero={hero}
        onMonth={(step) => {
          const next = stepMonth(month, step)
          void navigate(next === monthOf(today) ? REST_BASE : `${REST_BASE}?month=${next}`, { replace: true })
        }}
        onOpen={open}
        onExport={() => setExportOpen(true)}
        onFill={watches ? () => void fill() : null}
        fillCount={heroFills ? 0 : toFill.length}
        onSetWatches={data.assignment && !data.schedule ? () => void navigate(`/ship/${encodeURIComponent(data.assignment?.shipId ?? '')}`) : null}
      />
    </PageContainer>
  )
  const detail = shown ? (
    <RestDayPanel
      key={`${shown.day}@${shown.clock ?? ''}`}
      api={api}
      data={data}
      day={shown.day}
      clock={shown.clock}
      newOffset={defaultOffset(shown.day, data.days, today, offset)}
      now={now}
      today={today}
      plan={plan}
      skipped={selected?.kind === 'skipped'}
      onGo={(day, nextClock) => go(day, nextClock, true)}
      onConfirmed={confirmed}
      autosaveDelay={autosaveDelay}
    />
  ) : undefined

  return (
    <div className="contents" data-testid="rest" data-panels={capacity}>
      <PanelLayout list={list} detail={detail} compactPanel={openDay ? 'detail' : 'list'} detailKey={selected?.key ?? shown?.day ?? null} focusDetailOnChange />
      <RestExportSheet open={exportOpen} onClose={() => setExportOpen(false)} data={data} month={month} now={now} today={today} offsetMinutes={offset} plan={plan} />
    </div>
  )
}

function RestSkeleton() {
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" aria-hidden data-testid="rest-loading">
      <Skeleton height={220} className="rounded-card" />
      <Skeleton height={48} />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} height={72} />
      ))}
    </PageContainer>
  )
}
