import { useCallback, useId, useState } from 'react'

import { useAutosave } from '@/data/autosave'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator, DateField, type DateQuick } from '@/design/components'
import { cn } from '@/design/cn'
import { FieldFrame } from '@/design/components/Field'
import { fieldBoxClass } from '@/design/components/styles'
import type { Ymd } from '@/domain/types'

import { readOptionalText, useImmediateSave } from './saveHooks'

export interface AutosaveNotesProps {
  label: string
  initial: string
  save: (value: string | null) => Promise<void>
  source: string
  delay?: number
  maxLength?: number
  tooLongText: string
  /** Text may not be emptied: shows `requiredText` and keeps the last stored value. */
  required?: boolean
  requiredText?: string
  hint?: string
  rows?: number
  'data-testid'?: string
}

/** Multi-line text that saves itself (debounced, flushed on blur), in the inset field well. No clear button. */
export function AutosaveNotes({ label, initial, save, source, delay, maxLength = 4000, tooLongText, required = false, requiredText, hint, rows = 3, 'data-testid': testId }: AutosaveNotesProps) {
  const id = useId()
  const [draft, setDraft] = useState(initial)
  const [touched, setTouched] = useState(false)
  const read = readOptionalText(maxLength)(draft)
  const parsed: { ok: true; value: string | null } | { ok: false; error: string } = read.ok && required && read.value === null ? { ok: false, error: 'required' } : read
  const value = parsed.ok ? parsed.value : undefined
  const errorText = parsed.ok ? undefined : parsed.error === 'required' ? (touched ? requiredText : undefined) : tooLongText
  const write = useCallback(
    async (next: string | null | undefined) => {
      if (next === undefined) return
      try {
        await save(next)
      } catch (err) {
        reportError(err, { source })
        void haptics.error()
        throw err
      }
    },
    [save, source],
  )
  const { status, flush, retry } = useAutosave<string | null | undefined>({ value, save: write, delay })
  return (
    <FieldFrame
      id={id}
      label={label}
      hint={hint}
      hintId={`${id}-hint`}
      errorId={`${id}-error`}
      error={errorText}
      required={required}
      labelAside={<AutosaveIndicator status={status} onRetry={() => void retry()} />}
      className="group/field"
    >
      <div className={cn(fieldBoxClass({ error: Boolean(errorText) }), 'h-auto! items-stretch!')}>
        <textarea
          id={id}
          data-testid={testId}
          value={draft}
          rows={rows}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            setTouched(true)
            void flush()
          }}
          aria-invalid={errorText ? true : undefined}
          aria-describedby={errorText ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className="min-h-24 w-full resize-y bg-transparent night:resize-none px-0 py-3 text-body text-text outline-none placeholder:text-text-muted"
        />
      </div>
    </FieldFrame>
  )
}

export interface SavedDateFieldProps {
  label: string
  value: Ymd | null
  /** Writes the new date (null = cleared). Throwing shows "Not saved" with Retry. */
  save: (value: Ymd | null) => Promise<void>
  source: string
  hint?: string
  today: Ymd
  clearable?: boolean
  max?: Ymd
  min?: Ymd
  quick?: readonly DateQuick[]
  'data-testid'?: string
}

/** A date that saves the moment it is picked, with the autosave state beside its label. */
export function SavedDateField({ label, value, save, source, hint, today, clearable = true, max, min, quick, 'data-testid': testId }: SavedDateFieldProps) {
  const { status, run, retry } = useImmediateSave(source)
  const [shown, setShown] = useState<Ymd | null>(value)
  return (
    <div data-testid={testId} data-value={shown ?? ''}>
      <DateField
        label={label}
        value={shown}
        hint={hint}
        today={today}
        clearable={clearable}
        max={max}
        min={min}
        quick={quick}
        autosave={<AutosaveIndicator status={status} onRetry={retry} />}
        onChange={(next) => {
          setShown(next)
          void run(() => save(next))
        }}
      />
    </div>
  )
}
