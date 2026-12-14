import { useCallback, useId, useState } from 'react'

import { useAutosave } from '@/data/autosave'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator } from '@/design/components'
import { cn } from '@/design/cn'
import { FieldFrame } from '@/design/components/Field'
import { fieldBoxClass } from '@/design/components/styles'

export interface AutosaveTextProps {
  label: string
  initial: string
  /** Error text for the trimmed value, or null when it can be saved. */
  check: (value: string) => string | null
  save: (value: string) => Promise<void>
  source: string
  delay?: number
  rows?: number
  'data-testid'?: string
}

/**
 * A multi-line text that saves itself (debounced, flushed on blur), for checklist lines that run to a
 * sentence or two: the whole line stays readable while it is edited. Invalid text is never written;
 * the error shows once the field has been left.
 */
export function AutosaveText({ label, initial, check, save, source, delay, rows = 2, 'data-testid': testId }: AutosaveTextProps) {
  const id = useId()
  const [draft, setDraft] = useState(initial)
  const [touched, setTouched] = useState(false)
  const value = draft.trim()
  const error = check(value)
  const write = useCallback(
    async (next: string | null) => {
      if (next === null) return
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
  const { status, flush, retry } = useAutosave<string | null>({ value: error ? null : value, save: write, delay })
  const shownError = touched && error ? error : undefined
  return (
    <FieldFrame
      id={id}
      label={label}
      required
      error={shownError}
      hintId={`${id}-hint`}
      errorId={`${id}-error`}
      labelAside={error ? null : <AutosaveIndicator status={status} onRetry={() => void retry()} />}
      className="group/field"
    >
      <div className={cn(fieldBoxClass({ error: Boolean(shownError) }), 'h-auto items-stretch py-3')}>
        <textarea
          id={id}
          data-testid={testId}
          value={draft}
          rows={rows}
          onChange={(event) => setDraft(event.target.value.replace(/\n/g, ' '))}
          onBlur={() => {
            setTouched(true)
            void flush()
          }}
          onKeyDown={(event) => {
            // One line of a checklist is one sentence: Enter finishes the edit instead of adding a break.
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.blur()
            }
          }}
          enterKeyHint="done"
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError ? `${id}-error` : undefined}
          className="field-sizing-content min-h-12 w-full resize-none bg-transparent text-body text-inherit outline-none focus-visible:outline-none"
        />
      </div>
    </FieldFrame>
  )
}
