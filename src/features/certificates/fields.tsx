import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAutosave } from '@/data/autosave'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator, Checkbox, DateField, type DateQuick, TextAreaField } from '@/design/components'
import type { Ymd } from '@/domain/types'

import { readOptionalText } from './fieldUtils'

export interface AutosaveNotesProps {
  label: string
  initial: string
  save: (value: string | null) => Promise<void>
  source: string
  delay?: number
  maxLength?: number
  tooLongText: string
  'data-testid'?: string
}

/** Multi-line notes that save themselves (debounced, flushed on blur). No clear button (Phase 1 finding A-F2). */
export function AutosaveNotes({ label, initial, save, source, delay, maxLength = 4000, tooLongText, 'data-testid': testId }: AutosaveNotesProps) {
  const [draft, setDraft] = useState(initial)
  const parsed = readOptionalText(maxLength)(draft)
  const value = parsed.ok ? parsed.value : undefined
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
    <TextAreaField
      label={label}
      error={parsed.ok ? undefined : tooLongText}
      labelAside={<AutosaveIndicator status={status} onRetry={() => void retry()} />}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void flush()}
      data-testid={testId}
    />
  )
}

export interface ExpiryValue {
  value: Ymd | null
  noExpiry: boolean
}

export interface ExpiryFieldProps {
  value: ExpiryValue
  onChange: (next: ExpiryValue) => void
  min?: Ymd
  quick: readonly DateQuick[]
  today: Ymd
  error?: string
}

/**
 * The expiry date with a visible "No expiry" checkbox under it, kept in step with the switch inside the
 * date sheet, so the validation message ("…or tick No expiry") points at something on screen.
 */
export function ExpiryField({ value, onChange, min, quick, today, error }: ExpiryFieldProps) {
  const { t } = useTranslation('certificates')
  return (
    <div className="flex flex-col gap-1">
      <DateField
        label={t('fields.expiryDate')}
        hint={value.noExpiry ? undefined : t('fields.fromIssueHint')}
        required={!value.noExpiry}
        allowNoExpiry
        value={value.value}
        noExpiry={value.noExpiry}
        min={min}
        quick={quick}
        today={today}
        error={error}
        onChange={(next, change) => onChange({ value: next, noExpiry: change.noExpiry })}
      />
      {/* relative: the checkbox's visually hidden input is positioned inside this row, never against the page. */}
      <div className="relative -mx-3">
        <Checkbox label={t('fields.noExpiry')} checked={value.noExpiry} onChange={(noExpiry) => onChange({ value: noExpiry ? null : value.value, noExpiry })} data-testid="cert-no-expiry" />
      </div>
    </div>
  )
}
