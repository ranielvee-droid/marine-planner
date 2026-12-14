import { useCallback, useState, type ReactNode } from 'react'

/** When a field's own validation speaks (craft rule B7). */
export type ValidateOn = 'blur' | 'change'

export interface FieldValidation {
  /** The message to show now (pass it to the field's `error`), or undefined. */
  error: ReactNode | undefined
  /** Wire to the field's onBlur: reveals the message if the value is invalid when the user leaves. */
  onBlur: () => void
  /** On submit: reveals the message if invalid and returns whether the value is valid. */
  reveal: () => boolean
  /** Hides the message again (a reset form). */
  reset: () => void
}

/**
 * Validate on blur, not while typing (craft rule B7). The message appears when the user leaves an invalid
 * field (or on `reveal()` at submit). Once shown, the value is re-checked on every change, so the message
 * clears the moment the value is fixed; after that the next message waits for the next blur again.
 * `validateOn: 'change'` checks on every change from the start (a PIN, a live search).
 */
export function useFieldValidation<T>(
  value: T,
  validate: ((value: T) => ReactNode | null | undefined | false) | undefined,
  options: { validateOn?: ValidateOn } = {},
): FieldValidation {
  const { validateOn = 'blur' } = options
  const [revealed, setRevealed] = useState(false)
  const result = validate ? validate(value) : null
  const message = result === false || result === null || result === undefined || result === '' ? undefined : result
  // Fixed: hide, and wait for the next blur before speaking again (adjusting state while rendering, the
  // React pattern for state derived from a changed value; no effect, no extra paint).
  if (revealed && message === undefined) setRevealed(false)
  const onBlur = useCallback(() => {
    if (message !== undefined) setRevealed(true)
  }, [message])
  const reveal = useCallback(() => {
    if (message !== undefined) setRevealed(true)
    return message === undefined
  }, [message])
  const reset = useCallback(() => setRevealed(false), [])
  const shown = validateOn === 'change' || revealed
  return { error: shown ? message : undefined, onBlur, reveal, reset }
}
