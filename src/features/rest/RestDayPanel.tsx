import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator, Button, Card, CardHeader, CardTitle, Dialog, Figures, IconButton, InlineNotice, PageContainer, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { Check, ChevronLeft, ChevronRight, Globe, Minus, Plus, Trash2 } from '@/design/icons'
import { DAY_MIN, type TimelineInput, type WorkBlock, checkDays, dayStart, normaliseWork } from '@/domain/restHours'
import type { RestDay, Ymd } from '@/domain/types'
import { addDaysYmd } from '@/domain/ymd'
import { displayOffset, stepOffset } from '@/features/home/dashboard'
import { useSaveStatus } from '@/features/me/useSaveStatus'
import { AutosaveField } from '@/features/ship/AutosaveField'

import { longDay, useHours } from './format'
import { DATE_LINE_OFFSET, acrossDateLine, findRecord, type RestRow, watchWork } from './model'
import { RowStatus, RuleRows } from './parts'
import { RestGrid } from './RestGrid'
import type { RestData, RestDataApi } from './useRestData'

const REMARKS_MAX = 300

export interface RestDayPanelProps {
  api: RestDataApi
  data: RestData
  day: Ymd
  /** The clock that tells this day from another of the same date; null when it comes once. */
  clock: number | null
  /** The ship's time a new record starts with. */
  newOffset: number
  now: number
  today: Ymd
  plan: TimelineInput['plan']
  /** The ship crossed the date line and this date did not happen. */
  skipped?: boolean
  onGo: (day: Ymd, clock?: number | null) => void
  /** After "Confirm": the next day that still waits for it, if any. */
  onConfirmed: (day: RestDay) => void
  autosaveDelay?: number
}

/** One ship's day: mark the work, see the four checks, add a remark. Every change is saved at once. */
export function RestDayPanel({ api, data, day, clock, newOffset, now, today, plan, skipped = false, onGo, onConfirmed, autosaveDelay }: RestDayPanelProps) {
  const { t, i18n } = useTranslation('rest')
  const language = i18n.language
  const hours = useHours()
  const record = findRecord(data.days, day, clock)
  const [offsetDraft, setOffsetDraft] = useState<number | null>(null)
  const [draft, setDraft] = useState<WorkBlock[] | null>(null)
  const [clearOpen, setClearOpen] = useState(false)
  const saving = useSaveStatus('rest.save')
  const clockSaving = useSaveStatus('rest.clock')

  const offset = offsetDraft ?? record?.offsetMinutes ?? clock ?? newOffset
  const work = draft ?? record?.work ?? null
  // The day with what is marked now, so the checks follow the finger, not the disk.
  const checked = useMemo(() => {
    const own: RestDay | null = record ? { ...record, offsetMinutes: offset, work } : null
    const shown = own ?? (work ? { id: 'draft', personId: '', assignmentId: null, day, offsetMinutes: offset, work, comment: null, confirmedAt: null, createdAt: '', updatedAt: '' } : null)
    if (!shown) return null
    return checkDays([...data.days.filter((d) => d.id !== shown.id), shown], now, plan).find((c) => c.source.id === shown.id) ?? null
  }, [data.days, record, day, offset, work, now, plan])

  const start = checked?.start ?? dayStart(day, offset) ?? 0
  const length = checked?.length ?? DAY_MIN
  const over = start + length <= now
  const on = !over && start <= now
  const recorded = work !== null
  const toConfirm = record !== null && record.work !== null && record.confirmedAt === null && over && draft === null
  const row: RestRow = { key: day, day, clock, kind: recorded ? 'recorded' : skipped ? 'skipped' : day > today ? 'ahead' : 'missing', checked, toConfirm }
  const watches = watchWork(data.schedule)
  const before = data.days.findLast((d) => d.work !== null && d.day === addDaysYmd(day, -1))?.work ?? null

  const fail = (err: unknown, source: string): void => {
    reportError(err, { source })
    void haptics.error()
    toast({ message: t('day.saveFailed'), kind: 'error' })
  }
  const undo = (previous: RestDay | null, saved: RestDay): void => {
    ;(previous ? api.restore([previous]) : api.remove(saved.id)).catch((err: unknown) => fail(err, 'rest.undo'))
  }
  const write = (next: WorkBlock[], quick = false): void => {
    const previous = record
    const tidy = normaliseWork(next, length)
    setDraft(tidy)
    void saving.run(async () => {
      const saved = await api.save({ id: previous?.id, day, offsetMinutes: offset, work: tidy })
      setDraft((current) => (current === tidy ? null : current))
      if (quick) {
        void haptics.success()
        toast({ message: t('day.filled'), kind: 'success', action: { label: t('day.undo'), onAction: () => undo(previous, saved) } })
      }
    })
  }
  const setOffset = (step: number): void => {
    const next = stepOffset(offset, step)
    if (next === null) return
    void haptics.selection()
    setOffsetDraft(next)
    if (!record) return
    void clockSaving.run(async () => {
      await api.patch(record.id, { offsetMinutes: next })
      setOffsetDraft((current) => (current === next ? null : current))
      // This date comes twice and its clock names it: the address follows.
      if (clock !== null) onGo(day, next)
    })
  }
  const confirm = async (): Promise<void> => {
    if (!record) return
    try {
      const saved = await api.confirm(record.id)
      void haptics.success()
      toast({ message: t('confirm.done'), kind: 'success' })
      onConfirmed(saved)
    } catch (err) {
      fail(err, 'rest.confirm')
    }
  }
  const clear = async (): Promise<void> => {
    if (!record) return
    try {
      await api.remove(record.id)
      setClearOpen(false)
      setDraft(null)
      void haptics.success()
      toast({ message: t('day.cleared'), kind: 'success', action: { label: t('day.undo'), onAction: () => void api.restore([record]).catch((err: unknown) => fail(err, 'rest.undo')) } })
    } catch (err) {
      fail(err, 'rest.clear')
    }
  }

  const title = longDay(day, language)
  // Nothing recorded: filling it is the one thing to do here. Afterwards the same pills sit back.
  const quick = [
    watches ? { id: 'watches', label: t('day.useWatches'), work: watches } : null,
    { id: 'rest', label: t('day.allRest'), work: [] as WorkBlock[] },
    before ? { id: 'before', label: t('day.sameAsBefore'), work: before } : null,
  ].filter((q) => q !== null)

  return (
    <PageContainer variant="dashboard" className="@container flex flex-col gap-4 medium:gap-5" data-testid="rest-day" data-day={day} data-recorded={recorded}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 data-detail-heading tabIndex={-1} className="text-title font-strong text-balance text-text outline-none" data-testid="rest-day-title">
            {title}
          </h2>
          <div className="mt-2 flex min-h-8 flex-wrap items-center gap-2">
            <RowStatus row={row} size="md" />
            {!over && recorded ? <span className="text-label text-text-muted">{t('day.plan')}</span> : null}
          </div>
        </div>
        <div className="-mt-2 flex shrink-0">
          <IconButton icon={ChevronLeft} label={t('day.previous')} onClick={() => onGo(addDaysYmd(day, -1) ?? day)} data-testid="rest-previous-day" />
          <IconButton icon={ChevronRight} label={t('day.next')} onClick={() => onGo(addDaysYmd(day, 1) ?? day)} data-testid="rest-next-day" />
        </div>
      </div>

      {toConfirm ? (
        <InlineNotice
          kind="info"
          title={t('confirm.dayTitle')}
          data-testid="rest-confirm"
          action={
            <Button variant="primary" leadingIcon={Check} onClick={() => void confirm()} data-testid="rest-confirm-day">
              {t('confirm.dayAction')}
            </Button>
          }
        >
          {t('confirm.dayBody')}
        </InlineNotice>
      ) : null}
      {skipped && !recorded ? <InlineNotice kind="info">{t('day.skipped')}</InlineNotice> : null}
      {record && record.work === null && draft === null ? <InlineNotice kind="error">{t('day.unreadable')}</InlineNotice> : null}

      <div className="grid grid-cols-1 items-start gap-4 medium:gap-5 @min-[760px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card as="section" aria-labelledby="rest-work-title" className="flex min-w-0 flex-col gap-4 max-medium:p-4">
          <CardHeader>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <CardTitle id="rest-work-title" as="h3">
                {t('day.work')}
              </CardTitle>
              <AutosaveIndicator status={saving.status} onRetry={saving.retry} />
            </div>
          </CardHeader>
          <p className="text-body text-text" data-testid="rest-day-summary">
            {checked && work ? <Figures text={t('day.summary', { work: hours(checked.work), rest: hours(checked.rest) })} /> : t('day.empty')}
          </p>
          <div className="flex flex-wrap gap-2" data-testid="rest-quick">
            {quick.map((q, i) => (
              <Button key={q.id} variant={!recorded && i === 0 && q.id === 'watches' ? 'primary' : 'tonal'} onClick={() => write(q.work, true)} data-testid={`rest-quick-${q.id}`}>
                {q.label}
              </Button>
            ))}
          </div>
          <RestGrid work={work} length={length} now={over ? null : on ? now - start : 0} onChange={(next) => write(next)} label={t('day.gridLabel', { date: title })} />
          <Legend planned={!over} />
          <div className="flex flex-col gap-1 text-label text-text-muted">
            <p>{t('day.howTo')}</p>
            <p>{t('day.shortBreaks')}</p>
            {length !== DAY_MIN ? <p data-testid="rest-clock-change">{t(length > DAY_MIN ? 'day.longer' : 'day.shorter', { hours: hours(length) })}</p> : null}
          </div>
        </Card>

        <div className="flex min-w-0 flex-col gap-4 medium:gap-5">
          {checked?.checks ? (
            <Card as="section" aria-labelledby="rest-rules-title" className="flex flex-col gap-4">
              <CardHeader>
                <CardTitle id="rest-rules-title" as="h3">
                  {t('rules.title')}
                </CardTitle>
              </CardHeader>
              <RuleRows checks={checked.checks} now={now} offsetMinutes={offset} />
            </Card>
          ) : null}

          <Card as="section" aria-labelledby="rest-details-title" className="flex flex-col gap-4">
            <CardHeader>
              <CardTitle id="rest-details-title" as="h3">
                {t('day.details')}
              </CardTitle>
            </CardHeader>
            {record ? (
              <AutosaveField<string | null>
                key={record.id}
                label={t('day.remarks')}
                hint={t('day.remarksHint')}
                initial={record.comment ?? ''}
                parse={(raw) => (raw.trim().length > REMARKS_MAX ? { ok: false, error: t('day.tooLong') } : { ok: true, value: raw.trim() || null })}
                save={async (comment) => {
                  await api.patch(record.id, { comment })
                }}
                enterKeyHint="done"
                source="rest.remarks"
                delay={autosaveDelay}
                data-testid="rest-remarks"
              />
            ) : null}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3">
                    <p id="rest-clock-label" className="text-label font-strong text-text-muted">
                      {t('day.clock')}
                    </p>
                    <AutosaveIndicator status={clockSaving.status} onRetry={clockSaving.retry} />
                  </div>
                  <p className="numerals text-body font-strong text-text" data-testid="rest-clock" aria-live="polite">
                    {displayOffset(offset)}
                  </p>
                </div>
                <div role="group" aria-labelledby="rest-clock-label" className="flex gap-2">
                  <IconButton variant="outlined" icon={Minus} label={t('day.earlier')} disabled={stepOffset(offset, -30) === null} onClick={() => setOffset(-30)} data-testid="rest-clock-back" />
                  <IconButton variant="outlined" icon={Plus} label={t('day.later')} disabled={stepOffset(offset, 30) === null} onClick={() => setOffset(30)} data-testid="rest-clock-forward" />
                </div>
              </div>
              {record && Math.abs(offset) >= DATE_LINE_OFFSET ? (
                <Button variant="ghost" flush leadingIcon={Globe} onClick={() => onGo(day, acrossDateLine(offset))} data-testid="rest-repeat-date">
                  {t('day.repeat')}
                </Button>
              ) : null}
            </div>
          </Card>
        </div>
      </div>

      {record ? (
        <div className="border-t border-divider pt-4">
          <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setClearOpen(true)} className="-ml-3" data-testid="rest-clear">
            {t('day.clear')}
          </Button>
        </div>
      ) : null}
      <Dialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        role="alertdialog"
        title={t('day.clearTitle')}
        description={t('day.clearBody', { date: title })}
        actions={
          <>
            <Button variant="secondary" onClick={() => setClearOpen(false)} className="mr-auto">
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} onClick={() => void clear()} data-testid="rest-clear-confirm">
              {t('day.clear')}
            </Button>
          </>
        }
      />
    </PageContainer>
  )
}

function Legend({ planned }: { planned: boolean }) {
  const { t } = useTranslation('rest')
  const items = [
    { id: 'work', swatch: 'bg-accent' },
    ...(planned ? [{ id: 'planned', swatch: 'bg-accent-muted border border-accent' }] : []),
    { id: 'rest', swatch: 'border border-edge bg-surface-inset' },
  ]
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-label text-text-muted" aria-hidden>
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-2">
          <span className={cn('size-3.5 rounded-[4px]', item.swatch)} />
          {t(`legend.${item.id}`)}
        </li>
      ))}
    </ul>
  )
}
