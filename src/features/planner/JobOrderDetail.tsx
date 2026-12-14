import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { deleteJobOrder, setJobOrderStatus, updateJobOrder, type JobOrderPatch } from '@/data/repositories/jobOrders'
import { AutosaveIndicator, Button, Card, CardHeader, CardTitle, Checkbox, Dialog, PageContainer, PillGroup, toast } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { Check, RotateCcw, RotateCw, Trash2 } from '@/design/icons'
import { formatTimeOfDay, localParts, momentEndMs, shipMoment } from '@/domain/jobOrders'
import { JOB_ORDER_REMINDERS, type JobOrder, type JobOrderReminder, type JobOrderStatus, type Ymd } from '@/domain/types'
import { AutosaveNotes } from '@/features/certificates/fields'
import { useImmediateSave } from '@/features/certificates/fieldUtils'
import { AutosaveField } from '@/features/ship/AutosaveField'

import { GivenByField } from './GivenByField'
import { MomentFields, type MomentValue } from './MomentFields'
import { momentText } from './format'
import { JobHealthChip, JobStatusTag, PriorityTag } from './parts'

export interface JobOrderDetailProps {
  job: JobOrder
  nowMs: number
  today: Ymd
  /** The ship's clock now (settings.time.zoneOffsetMinutes). */
  offsetMinutes: number
  givenBySuggestions: readonly string[]
  onSaved: (job: JobOrder) => void
  onDeleted: (job: JobOrder) => void
  autosaveDelay?: number
}

/** A moment field's value on today's ship clock. */
function toValue(moment: JobOrder['due'] | null, offset: number): MomentValue {
  if (!moment) return { date: null, minutes: null }
  const local = localParts(moment, offset)
  return { date: local.date, minutes: local.minutes }
}

/**
 * One job order: its status with one-tap Start and Mark done, then every field autosaved as it is
 * edited (title, who gave it, details, start and due on the ship's clock, reminder, priority, notes),
 * and Delete at the bottom, far from Mark done (craft rule C5), behind a confirm.
 */
export function JobOrderDetail({ job, nowMs, today, offsetMinutes, givenBySuggestions, onSaved, onDeleted, autosaveDelay }: JobOrderDetailProps) {
  const { t, i18n } = useTranslation('planner')
  const db = useDb()
  const language = i18n.language
  const [busy, setBusy] = useState<JobOrderStatus | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const reminder = useImmediateSave('planner.reminder')
  const priority = useImmediateSave('planner.priority')

  const save = useCallback(
    async (patch: JobOrderPatch): Promise<void> => {
      const updated = await updateJobOrder(db, job.id, patch)
      onSaved(updated)
      requestAlertsReschedule(db)
    },
    [db, job.id, onSaved],
  )

  const changeStatus = async (status: JobOrderStatus): Promise<void> => {
    if (busy) return
    setBusy(status)
    try {
      const updated = await setJobOrderStatus(db, job.id, status)
      onSaved(updated)
      requestAlertsReschedule(db)
      void (status === 'done' ? haptics.success() : haptics.selection())
      toast({ message: status === 'done' ? t('detail.doneToast') : status === 'in_progress' ? t('detail.startedToast') : t('detail.reopenedToast'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'planner.status' })
      void haptics.error()
      toast({ message: t('detail.saveFailed'), kind: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const confirmDelete = async (): Promise<void> => {
    setDeleting(true)
    try {
      await deleteJobOrder(db, job.id)
      setDeleteOpen(false)
      void haptics.success()
      toast({ message: t('delete.done'), kind: 'success' })
      requestAlertsReschedule(db)
      onDeleted(job)
    } catch (err) {
      reportError(err, { source: 'planner.delete' })
      void haptics.error()
      toast({ message: t('delete.failed'), kind: 'error' })
    } finally {
      setDeleting(false)
    }
  }

  const momentPatch = (next: MomentValue): { date: string; time: string | null; offsetMinutes: number } | null =>
    next.date ? { date: next.date, time: next.minutes === null ? null : formatTimeOfDay(next.minutes), offsetMinutes } : null

  const due = toValue(job.due, offsetMinutes)
  const start = toValue(job.start, offsetMinutes)
  /** Start after due? Compared as instants on today's ship clock. */
  const startAfterDue = (s: MomentValue, d: MomentValue): boolean => {
    if (!s.date || !d.date) return false
    const sm = shipMoment(s.date, s.minutes, offsetMinutes)
    const dm = shipMoment(d.date, d.minutes, offsetMinutes)
    return Boolean(sm && dm && Date.parse(sm.at) > momentEndMs(dm))
  }
  const enteredElsewhere = job.due.hasTime && job.due.offsetMinutes !== offsetMinutes

  return (
    <PageContainer className="flex flex-col gap-4 medium:gap-5" data-testid="planner-job-detail" data-job-id={job.id} data-status={job.status}>
      <DetailTitle data-testid="planner-job-title-heading">{job.title || t('detail.untitled')}</DetailTitle>

      {/* Status: a placard and the one-tap actions, flat on the panel (soft-surface §5b). */}
      <section aria-labelledby="planner-status-title" className="flex flex-col gap-3" data-testid="planner-job-status">
        <h3 id="planner-status-title" className="visually-hidden">
          {t('detail.status')}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <JobHealthChip job={job} nowMs={nowMs} size="md" />
          <JobStatusTag status={job.status} showToDo size="md" />
          <PriorityTag job={job} size="md" />
        </div>
        <p className="text-body text-text-muted" data-testid="planner-job-due-line">
          {job.status === 'done' && job.doneAt
            ? t('detail.doneAt', { when: momentText({ at: job.doneAt, offsetMinutes, hasTime: true }, offsetMinutes, language) })
            : job.due.hasTime
              ? t('detail.dueAt', { when: momentText(job.due, offsetMinutes, language) })
              : t('detail.dueBy', { date: formatYmdDisplay(localParts(job.due).date, language) })}
        </p>
        <div className="flex flex-wrap gap-2">
          {job.status === 'to_do' ? (
            <Button variant="secondary" leadingIcon={RotateCw} loading={busy === 'in_progress'} busyLabel={t('detail.starting')} disabled={busy !== null} onClick={() => void changeStatus('in_progress')} data-testid="planner-start">
              {t('detail.start')}
            </Button>
          ) : null}
          {job.status !== 'done' ? (
            <Button variant="primary" leadingIcon={Check} loading={busy === 'done'} busyLabel={t('detail.marking')} disabled={busy !== null} onClick={() => void changeStatus('done')} data-testid="planner-mark-done">
              {t('detail.markDone')}
            </Button>
          ) : (
            <Button variant="secondary" leadingIcon={RotateCcw} loading={busy === 'to_do'} busyLabel={t('detail.reopening')} disabled={busy !== null} onClick={() => void changeStatus('to_do')} data-testid="planner-reopen">
              {t('detail.reopen')}
            </Button>
          )}
        </div>
      </section>

      <Card as="section" aria-labelledby="planner-job-section" className="flex flex-col gap-4">
        <CardHeader>
          <CardTitle id="planner-job-section" as="h3">
            {t('detail.job')}
          </CardTitle>
        </CardHeader>
        <AutosaveField<string>
          label={t('fields.title')}
          required
          initial={job.title}
          parse={(raw) => {
            const v = raw.trim()
            if (!v) return { ok: false, error: t('fields.titleRequired') }
            return v.length > 200 ? { ok: false, error: t('fields.tooLong') } : { ok: true, value: v }
          }}
          save={(title) => save({ title })}
          source="planner.title"
          delay={autosaveDelay}
          data-testid="planner-field-title"
        />
        <GivenByField initial={job.givenBy ?? ''} suggestions={givenBySuggestions} onSave={(givenBy) => save({ givenBy })} delay={autosaveDelay} />
        <AutosaveNotes
          label={t('fields.details')}
          initial={job.details ?? ''}
          save={(details) => save({ details })}
          source="planner.details"
          delay={autosaveDelay}
          tooLongText={t('fields.tooLong')}
          data-testid="planner-field-details"
        />
      </Card>

      <Card as="section" aria-labelledby="planner-when-section" className="@container flex flex-col gap-4">
        <CardHeader>
          <CardTitle id="planner-when-section" as="h3">
            {t('detail.when')}
          </CardTitle>
        </CardHeader>
        <MomentFields
          dateLabel={t('fields.dueDate')}
          timeLabel={t('fields.dueTime')}
          timeHint={t('fields.timeHint')}
          value={due}
          required
          min={start.date ?? undefined}
          today={today}
          checkTime={(next) => (startAfterDue(start, next) ? t('fields.dueBeforeStart') : null)}
          onSave={async (next) => {
            const patch = momentPatch(next)
            if (patch) await save({ due: patch })
          }}
          source="planner.due"
          testId="planner-field-due"
          autosaveDelay={autosaveDelay}
        />
        {enteredElsewhere ? (
          <p className="text-label text-text-muted" data-testid="planner-entered-at">
            {t('detail.enteredAt', { time: momentText(job.due, job.due.offsetMinutes, language) })}
          </p>
        ) : null}
        <MomentFields
          dateLabel={t('fields.startDate')}
          timeLabel={t('fields.startTime')}
          timeHint={t('fields.startHint')}
          value={start}
          clearable
          max={due.date ?? undefined}
          today={today}
          checkTime={(next) => (startAfterDue(next, due) ? t('fields.startAfterDue') : null)}
          onSave={async (next) => save({ start: momentPatch(next) })}
          source="planner.start"
          testId="planner-field-start"
          autosaveDelay={autosaveDelay}
        />
        <div className="flex flex-col gap-1" data-testid="planner-field-reminder">
          <div className="flex min-h-5 items-end justify-between gap-3">
            <span id="planner-reminder-label" className="text-label font-strong text-text-muted">
              {t('fields.reminder')}
            </span>
            <AutosaveIndicator status={reminder.status} onRetry={reminder.retry} />
          </div>
          <PillGroup<JobOrderReminder>
            labelledBy="planner-reminder-label"
            label={t('fields.reminder')}
            options={JOB_ORDER_REMINDERS.map((r) => ({ value: r, label: t(`reminder.${r}`) }))}
            value={job.reminder}
            onChange={(next) => void reminder.run(() => save({ reminder: next }))}
            testId="planner-reminder-pills"
          />
          <p className="text-label text-text-muted">{job.due.hasTime ? t('fields.reminderHint') : t('fields.reminderHintDay')}</p>
        </div>
        <div className="relative -mx-3 flex items-center justify-between gap-3" data-testid="planner-field-priority">
          <Checkbox
            label={t('fields.highPriority')}
            description={t('fields.highPriorityHint')}
            checked={job.priority === 'high'}
            onChange={(checked) => void priority.run(() => save({ priority: checked ? 'high' : 'normal' }))}
          />
          <span className="pr-3">
            <AutosaveIndicator status={priority.status} onRetry={priority.retry} />
          </span>
        </div>
      </Card>

      <Card as="section" aria-label={t('fields.notes')}>
        <AutosaveNotes
          label={t('fields.notes')}
          initial={job.notes ?? ''}
          save={(notes) => save({ notes })}
          source="planner.notes"
          delay={autosaveDelay}
          tooLongText={t('fields.tooLong')}
          data-testid="planner-field-notes"
        />
      </Card>

      <div className="border-t border-divider pt-4">
        <Button variant="danger-ghost" leadingIcon={Trash2} onClick={() => setDeleteOpen(true)} className="-ml-3" data-testid="planner-delete">
          {t('detail.delete')}
        </Button>
      </div>

      <Dialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        role="alertdialog"
        title={t('delete.title')}
        description={t('delete.body', { title: job.title || t('detail.untitled') })}
        actions={
          <>
            <Button variant="secondary" disabled={deleting} onClick={() => setDeleteOpen(false)} className="mr-auto">
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} loading={deleting} busyLabel={t('delete.busy')} onClick={() => void confirmDelete()} data-testid="planner-delete-confirm">
              {t('detail.delete')}
            </Button>
          </>
        }
      />
    </PageContainer>
  )
}

