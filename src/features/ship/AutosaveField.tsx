import { useCallback, useState, type KeyboardEvent } from 'react'

import { useAutosave } from '@/data/autosave'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator, TextField, type TextFieldProps } from '@/design/components'

/** Result of reading a field: the value to store, or an error (key or text, see `formatError`). */
export type FieldParse<T> = (raw: string) => { ok: true; value: T } | { ok: false; error: string }

const INVALID: unique symbol = Symbol('invalid')

export interface AutosaveFieldProps<T> extends Omit<TextFieldProps, 'value' | 'onChange' | 'autosave' | 'error' | 'defaultValue' | 'onClear' | 'clearLabel'> {
  /** Text shown first (the stored value). */
  initial: string
  parse: FieldParse<T>
  /** Turns the parse error into the text shown (e.g. an i18n lookup). Default: shown as is. */
  formatError?: (error: string) => string
  /** Writes the parsed value. Throwing shows "Not saved – retry". */
  save: (value: NoInfer<T>) => Promise<void>
  /** Where errors are reported from (error log `source`). */
  source: string
  /** Debounce (ms); tests pass 0. */
  delay?: number
  /** How a valid value is shown after the field loses focus (e.g. `20261001` → `2026-10-01`). */
  display?: (value: NoInfer<T>) => string
}

/**
 * One text field that saves itself (docs/architecture.md §7): debounced, flushed on blur, with
 * the autosave status beside the label. Invalid text is never written: the field shows the error
 * (after the first blur) and keeps the last good value stored. No clear button: one stray tap
 * would erase a saved record with nothing to undo. A save needs no haptic (the indicator shows it);
 * a failed save buzzes.
 *
 * Enter moves to the next field of the same card (`enterKeyHint` "next", the default); give the
 * card's last field `enterKeyHint="done"` and Enter closes the keyboard, which saves.
 */
export function AutosaveField<T>({ initial, parse, formatError, save, source, delay, display, onBlur, onKeyDown, enterKeyHint = 'next', ...rest }: AutosaveFieldProps<T>) {
  const [draft, setDraft] = useState(initial)
  const [touched, setTouched] = useState(false)
  const parsed = parse(draft)
  const value: T | typeof INVALID = parsed.ok ? parsed.value : INVALID

  const write = useCallback(
    async (next: T | typeof INVALID): Promise<void> => {
      if (next === INVALID) return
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

  const { status, flush, retry } = useAutosave<T | typeof INVALID>({ value, save: write, delay })

  return (
    <TextField
      {...rest}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={(event) => {
        setTouched(true)
        if (parsed.ok && display) {
          const shown = display(parsed.value)
          if (shown !== draft) setDraft(shown)
        }
        onBlur?.(event)
        void flush()
      }}
      enterKeyHint={enterKeyHint}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (!event.defaultPrevented) moveOnEnter(event, enterKeyHint)
      }}
      error={!parsed.ok && touched ? (formatError ? formatError(parsed.error) : parsed.error) : undefined}
      autosave={parsed.ok ? <AutosaveIndicator status={status} onRetry={() => void retry()} /> : null}
    />
  )
}

const FIELD_SELECTOR = 'input:not([type="hidden"]):not([disabled]):not([readonly]), textarea:not([disabled]):not([readonly])'

/** Enter: "next" focuses the next text field in the same card (section), anything else closes the keyboard. */
function moveOnEnter(event: KeyboardEvent<HTMLInputElement>, hint: string): void {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
  const input = event.currentTarget
  event.preventDefault()
  if (hint === 'next') {
    const scope = input.closest('section, form') ?? input.ownerDocument
    const fields = Array.from(scope.querySelectorAll<HTMLElement>(FIELD_SELECTOR))
    const next = fields[fields.indexOf(input) + 1]
    if (next) {
      next.focus()
      return
    }
  }
  input.blur()
}
