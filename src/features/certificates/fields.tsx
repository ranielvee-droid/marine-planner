import { useCallback, useId, useState } from 'react'

import { useAutosave } from '@/data/autosave'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator } from '@/design/components'
import { cn } from '@/design/cn'
import { FieldFrame } from '@/design/components/Field'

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
  const id = useId()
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
    <FieldFrame
      id={id}
      label={label}
      hintId={`${id}-hint`}
      errorId={`${id}-error`}
      error={parsed.ok ? undefined : tooLongText}
      labelAside={<AutosaveIndicator status={status} onRetry={() => void retry()} />}
      className="group/field"
    >
      <textarea
        id={id}
        data-testid={testId}
        value={draft}
        rows={4}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void flush()}
        aria-invalid={parsed.ok ? undefined : true}
        className={cn(
          'min-h-28 w-full resize-y rounded-field border-2 bg-surface px-4 py-3 text-body text-text outline-none transition-colors duration-(--duration-1) ease-out placeholder:text-text-muted',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
          parsed.ok ? 'border-border-strong focus:border-accent' : 'border-status-overdue-border',
        )}
      />
    </FieldFrame>
  )
}
