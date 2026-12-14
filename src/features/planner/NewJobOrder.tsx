import { useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { createJobOrder } from '@/data/repositories/jobOrders'
import { Button, DateField, PageContainer, PillGroup, TextField, toast, useFieldValidation } from '@/design/components'
import { Plus } from '@/design/icons'
import { formatTimeOfDay, parseTimeOfDay } from '@/domain/jobOrders'
import { JOB_ORDER_REMINDERS, type JobOrder, type JobOrderReminder, type Ymd } from '@/domain/types'

import { GiverPills } from './GivenByField'
import { useGiverOptions } from './givers'

export interface NewJobOrderProps {
  personId: string
  /** The current contract: the job follows it. */
  assignmentId: string | null
  /** The day chosen on the calendar (the due date to start from). */
  initialDate: Ymd
  today: Ymd
  offsetMinutes: number
  givenBySuggestions: readonly string[]
  onCreated: (job: JobOrder) => void
  onCancel: () => void
}

/**
 * The create step: only what a job order needs to exist (Hick's law): its title, who gave it, when it is
 * due and the reminder. Details, the start and notes are added on the job itself, where every field saves
 * as it is edited. The due date starts on the day chosen on the calendar; the reminder starts at "1 h
 * before" (the safe default). Enter moves to the next field; the last one submits.
 */
export function NewJobOrder({ personId, assignmentId, initialDate, today, offsetMinutes, givenBySuggestions, onCreated, onCancel }: NewJobOrderProps) {
  const { t } = useTranslation('planner')
  const db = useDb()
  const formRef = useRef<HTMLFormElement>(null)
  const [title, setTitle] = useState('')
  const [givenBy, setGivenBy] = useState('')
  const [date, setDate] = useState<Ymd | null>(initialDate)
  const [time, setTime] = useState('')
  const [reminder, setReminder] = useState<JobOrderReminder>('hour_before')
  const [saving, setSaving] = useState(false)
  const [dateError, setDateError] = useState<string | null>(null)
  const options = useGiverOptions(givenBySuggestions)

  const titleCheck = useFieldValidation(title, (v) => (v.trim() === '' ? t('fields.titleRequired') : v.trim().length > 200 ? t('fields.tooLong') : null))
  const timeCheck = useFieldValidation(time, (v) => (parseTimeOfDay(v).ok ? null : t('fields.timeInvalid')))

  const submit = async (): Promise<void> => {
    if (saving) return
    const okTitle = titleCheck.reveal()
    const okTime = timeCheck.reveal()
    if (!date) setDateError(t('fields.dueRequired'))
    if (!okTitle || !okTime || !date) {
      void haptics.error()
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    const parsed = parseTimeOfDay(time)
    setSaving(true)
    try {
      const job = await createJobOrder(db, {
        personId,
        assignmentId,
        title: title.trim(),
        givenBy: givenBy.trim() || null,
        due: { date, time: parsed.ok && parsed.minutes !== null ? formatTimeOfDay(parsed.minutes) : null, offsetMinutes },
        reminder,
      })
      void haptics.success()
      toast({ message: t('create.done'), kind: 'success' })
      if (reminder !== 'none') requestAlertsReschedule(db)
      onCreated(job)
    } catch (err) {
      reportError(err, { source: 'planner.create' })
      void haptics.error()
      toast({ message: t('create.failed'), kind: 'error' })
      setSaving(false)
    }
  }

  return (
    <PageContainer variant="form" className="flex flex-col gap-5" data-testid="planner-new">
      <DetailTitle data-testid="planner-new-heading">{t('create.title')}</DetailTitle>
      <form
        ref={formRef}
        noValidate
        className="@container flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <TextField
          label={t('fields.title')}
          hint={t('fields.titleHint')}
          required
          value={title}
          autoComplete="off"
          enterKeyHint="next"
          error={titleCheck.error}
          onBlur={titleCheck.onBlur}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => moveOnEnter(event)}
          data-testid="planner-new-title"
        />
        <div className="flex flex-col gap-2">
          <TextField
            label={t('fields.givenBy')}
            hint={t('fields.givenByHint')}
            value={givenBy}
            autoComplete="off"
            enterKeyHint="next"
            onChange={(event) => setGivenBy(event.target.value)}
            onKeyDown={(event) => moveOnEnter(event)}
            data-testid="planner-new-given-by"
          />
          <GiverPills
            options={options}
            value={givenBy}
            onPick={(name) => {
              void haptics.selection()
              setGivenBy(name)
            }}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 @min-[28rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div data-testid="planner-new-due">
            <DateField
              label={t('fields.dueDate')}
              value={date}
              required
              today={today}
              quick={['today']}
              error={dateError ?? undefined}
              onChange={(next) => {
                setDate(next)
                setDateError(null)
              }}
            />
          </div>
          <TextField
            label={t('fields.dueTime')}
            hint={t('fields.timeHint')}
            value={time}
            inputMode="decimal"
            autoComplete="off"
            numeric
            enterKeyHint="done"
            error={timeCheck.error}
            onChange={(event) => setTime(event.target.value)}
            onBlur={() => {
              timeCheck.onBlur()
              const parsed = parseTimeOfDay(time)
              if (parsed.ok && parsed.minutes !== null) setTime(formatTimeOfDay(parsed.minutes))
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                void submit()
              }
            }}
            data-testid="planner-new-time"
          />
        </div>
        <div className="flex flex-col gap-1">
          <span id="planner-new-reminder-label" className="text-label font-strong text-text-muted">
            {t('fields.reminder')}
          </span>
          <PillGroup<JobOrderReminder>
            labelledBy="planner-new-reminder-label"
            label={t('fields.reminder')}
            options={JOB_ORDER_REMINDERS.map((r) => ({ value: r, label: t(`reminder.${r}`) }))}
            value={reminder}
            onChange={setReminder}
            testId="planner-new-reminder"
          />
          <p className="text-label text-text-muted">{time.trim() ? t('fields.reminderHint') : t('fields.reminderHintDay')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-divider pt-4">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving} data-testid="planner-new-cancel">
            {t('create.cancel')}
          </Button>
          <Button type="submit" variant="primary" leadingIcon={Plus} loading={saving} busyLabel={t('create.busy')} className="ml-auto" data-testid="planner-new-submit">
            {t('create.submit')}
          </Button>
        </div>
      </form>
    </PageContainer>
  )
}

/** Enter in a field that is not the last moves to the next text field of the form. */
function moveOnEnter(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
  event.preventDefault()
  const form = event.currentTarget.form
  if (!form) return
  const fields = Array.from(form.querySelectorAll<HTMLInputElement>('input:not([type="hidden"]):not([disabled])'))
  const next = fields[fields.indexOf(event.currentTarget) + 1]
  if (next) next.focus()
}
