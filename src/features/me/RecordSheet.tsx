import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AutosaveIndicator, Button, DateField, Sheet } from '@/design/components'
import type { Ymd } from '@/domain/types'
import { AutosaveField } from '@/features/ship/AutosaveField'

import type { MeRead } from './fields'
import { useSaveStatus } from './useSaveStatus'

/** One text field of a record sheet. `K` is the record's key for the value. */
export interface RecordTextField<K extends string> {
  kind?: 'text'
  key: K
  label: string
  hint?: string
  placeholder?: string
  required?: boolean
  parse: (raw: string) => MeRead<unknown>
  /** Text shown for the stored value (default: the value as text, blank for null). */
  show?: (value: unknown) => string
  inputMode?: 'text' | 'tel' | 'email' | 'numeric' | 'decimal'
  autoComplete?: string
  autoCapitalize?: string
  numeric?: boolean
  unit?: string
  /** Rendered under the field (e.g. a Call link). */
  after?: (value: unknown) => ReactNode
}

export interface RecordDateField<K extends string> {
  kind: 'date'
  key: K
  label: string
  hint?: string
  required?: boolean
  /** Error shown under the field (e.g. "Sign-off is before sign-on"). */
  error?: (values: Record<string, unknown>) => string | undefined
}

export type RecordField<K extends string> = RecordTextField<K> | RecordDateField<K>

export interface RecordSheetProps<K extends string> {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  /** Above the fields (e.g. the bank storage notice). */
  notice?: ReactNode
  fields: readonly RecordField<K>[]
  /** Current stored values (by key); empty for a new record. */
  values: Partial<Record<K, unknown>>
  /** Writes one field (creates the record on the first save). Throwing shows "Not saved – retry". */
  save: (patch: Partial<Record<K, unknown>>) => Promise<void>
  /** Footer action left of Done (e.g. Delete), only for a stored record. */
  extraAction?: ReactNode
  today: Ymd
  delay?: number
  source: string
  /** Prefix for field test ids: `<testId>-<key>`. */
  testId: string
}

const showDefault = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

/**
 * A sheet of autosaved fields for one record (next of kin, employer, bank account, manual sea
 * service). Each field saves itself; "Done" only closes. Nothing is kept outside the database.
 */
export function RecordSheet<K extends string>({ open, onClose, title, description, notice, fields, values, save, extraAction, today, delay, source, testId }: RecordSheetProps<K>) {
  const { t } = useTranslation('me')
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      actions={
        <>
          {/* Delete stays on the far side of the row from Done (craft rule C5). */}
          {extraAction ? <span className="mr-auto">{extraAction}</span> : null}
          <Button variant="primary" size="lg" onClick={onClose} data-testid={`${testId}-done`}>
            {t('sheet.done')}
          </Button>
        </>
      }
    >
      {open ? (
        <div className="flex flex-col gap-4" data-testid={testId}>
          {notice}
          <section className="flex flex-col gap-4">
            {fields.map((field, index) =>
              field.kind === 'date' ? (
                <DateRecordField key={field.key} field={field} values={values} save={save} today={today} source={source} testId={`${testId}-${field.key}`} />
              ) : (
                <TextRecordField
                  key={field.key}
                  field={field}
                  value={values[field.key]}
                  save={save}
                  delay={delay}
                  source={source}
                  last={index === fields.length - 1}
                  onDone={onClose}
                  testId={`${testId}-${field.key}`}
                />
              ),
            )}
          </section>
        </div>
      ) : null}
    </Sheet>
  )
}

function TextRecordField<K extends string>({
  field,
  value,
  save,
  delay,
  source,
  last,
  onDone,
  testId,
}: {
  field: RecordTextField<K>
  value: unknown
  save: (patch: Partial<Record<K, unknown>>) => Promise<void>
  delay?: number
  source: string
  last: boolean
  onDone: () => void
  testId: string
}) {
  const { t } = useTranslation('me')
  // The initial text is read once per opening (the sheet body remounts when it opens).
  const [initial] = useState(() => (field.show ?? showDefault)(value))
  return (
    <div className="flex flex-col gap-1">
      <AutosaveField<unknown>
        label={field.label}
        hint={field.hint}
        placeholder={field.placeholder}
        required={field.required}
        inputMode={field.inputMode}
        autoComplete={field.autoComplete ?? 'off'}
        autoCapitalize={field.autoCapitalize}
        numeric={field.numeric}
        suffix={field.unit}
        spellCheck={field.numeric ? false : undefined}
        enterKeyHint={last ? 'done' : 'next'}
        initial={initial}
        parse={field.parse}
        // Enter moves to the next field; on the last one it saves and closes the sheet when the value
        // reads (craft rule B5), and otherwise leaves the field so the message shows.
        onKeyDown={(event) => {
          if (!last || event.key !== 'Enter' || event.nativeEvent.isComposing || !field.parse(event.currentTarget.value).ok) return
          event.preventDefault()
          event.currentTarget.blur()
          onDone()
        }}
        display={field.show}
        formatError={(key) => t(`errors.${key}`)}
        save={(v) => save({ [field.key]: v } as Partial<Record<K, unknown>>)}
        source={source}
        delay={delay}
        data-testid={testId}
      />
      {field.after ? field.after(value) : null}
    </div>
  )
}

function DateRecordField<K extends string>({
  field,
  values,
  save,
  today,
  source,
  testId,
}: {
  field: RecordDateField<K>
  values: Partial<Record<K, unknown>>
  save: (patch: Partial<Record<K, unknown>>) => Promise<void>
  today: Ymd
  source: string
  testId: string
}) {
  const { status, run, retry } = useSaveStatus(source)
  const raw = values[field.key]
  const value = typeof raw === 'string' ? raw : null
  return (
    <div data-testid={testId} data-value={value ?? ''}>
      <DateField
        label={field.label}
        hint={field.hint}
        required={field.required}
        value={value}
        today={today}
        quick={['today']}
        error={field.error?.(values as Record<string, unknown>)}
        autosave={<AutosaveIndicator status={status} onRetry={retry} />}
        onChange={(next) => void run(() => save({ [field.key]: next } as Partial<Record<K, unknown>>))}
      />
    </div>
  )
}
