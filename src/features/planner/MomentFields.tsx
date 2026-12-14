import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AutosaveIndicator, DateField } from '@/design/components'
import { formatTimeOfDay, parseTimeOfDay } from '@/domain/jobOrders'
import type { Ymd } from '@/domain/types'
import { useImmediateSave } from '@/features/certificates/fieldUtils'
import { AutosaveField } from '@/features/ship/AutosaveField'

export interface MomentValue {
  date: Ymd | null
  /** Minute of the day, or null for the whole day. */
  minutes: number | null
}

export interface MomentFieldsProps {
  dateLabel: string
  timeLabel: string
  timeHint: string
  value: MomentValue
  required?: boolean
  /** Offer "Clear" in the date sheet (the start is optional). */
  clearable?: boolean
  min?: Ymd
  max?: Ymd
  today: Ymd
  /** Saves the date and time together. Throwing shows "Not saved" with Retry. */
  onSave: (next: MomentValue) => Promise<void>
  /** Extra check of a time against the other moment (start before due); an error text or null. */
  checkTime?: (next: MomentValue) => string | null
  source: string
  testId: string
  autosaveDelay?: number
}

/**
 * A ship's date (DateField, one save per pick) and its time (typed, saved as it settles and on blur).
 * The time is optional: blank means "by the end of the day". Typed times are read liberally ("1430",
 * "14.30", "2:30 pm") and shown back as 14:30 once the field is left.
 */
export function MomentFields({ dateLabel, timeLabel, timeHint, value, required, clearable, min, max, today, onSave, checkTime, source, testId, autosaveDelay }: MomentFieldsProps) {
  const { t } = useTranslation('planner')
  const { status, run, retry } = useImmediateSave(`${source}.date`)
  const [date, setDate] = useState<Ymd | null>(value.date)
  const [minutes, setMinutes] = useState<number | null>(value.minutes)

  return (
    <div className="grid grid-cols-1 gap-4 @min-[28rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" data-testid={testId}>
      <DateField
        label={dateLabel}
        value={date}
        required={required}
        clearable={clearable}
        min={min}
        max={max}
        today={today}
        quick={['today']}
        autosave={<AutosaveIndicator status={status} onRetry={retry} />}
        onChange={(next) => {
          const previous = date
          setDate(next)
          // Clearing the date clears the time with it.
          const nextValue = { date: next, minutes: next ? minutes : null }
          void run(() => onSave(nextValue)).then((ok) => {
            if (!ok) setDate(previous)
          })
        }}
      />
      <AutosaveField<number | null>
        key={date === null ? 'no-date' : 'date'}
        label={timeLabel}
        hint={timeHint}
        initial={value.minutes === null ? '' : formatTimeOfDay(value.minutes)}
        inputMode="decimal"
        autoComplete="off"
        numeric
        disabled={date === null}
        parse={(raw) => {
          const parsed = parseTimeOfDay(raw)
          if (!parsed.ok) return { ok: false, error: t('fields.timeInvalid') }
          const extra = checkTime?.({ date, minutes: parsed.minutes })
          return extra ? { ok: false, error: extra } : { ok: true, value: parsed.minutes }
        }}
        display={(m) => (m === null ? '' : formatTimeOfDay(m))}
        save={async (m) => {
          setMinutes(m)
          await onSave({ date, minutes: m })
        }}
        source={`${source}.time`}
        delay={autosaveDelay ?? 1200}
        enterKeyHint="done"
        data-testid={`${testId}-time`}
      />
    </div>
  )
}
