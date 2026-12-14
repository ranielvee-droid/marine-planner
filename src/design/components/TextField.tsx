import { forwardRef, useId, useState, type ChangeEvent, type FocusEvent, type InputHTMLAttributes, type ReactNode } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, X } from '../icons'
import { FieldFrame } from './Field'
import { fieldBoxClass } from './styles'
import { useFieldValidation, type ValidateOn } from './validation'

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  /**
   * The visible label above the box (craft rule C11): always present. `placeholder` is only a format
   * example ("e.g. 13 Jun 2027") or absent; it never stands in for the label.
   */
  label: ReactNode
  hint?: ReactNode
  /** Names the problem and the fix. Sets aria-invalid and role=alert. Wins over `validate`. */
  error?: ReactNode
  /**
   * The field's own check: returns the message (problem and fix) or nothing when valid. Shown per
   * `validateOn`: by default after the user leaves the field (craft rule B7), then re-checked on each
   * change so it clears as soon as the value is fixed. For a form-level check use `useFieldValidation`.
   */
  validate?: (value: string) => ReactNode | null | undefined | false
  /** `blur` (default): validate when the user leaves the field, not while typing. `change`: on every change. */
  validateOn?: ValidateOn
  /** Inside the box, before the value (icon or short text such as "IMO"). */
  prefix?: ReactNode
  /** Inside the box, after the value (unit such as "kn"). */
  suffix?: ReactNode
  /** Autosave slot, shown at the right of the label: pass <AutosaveIndicator status=... />. */
  autosave?: ReactNode
  /** Shows a 48 dp clear button when there is a value. Needs `clearLabel`. */
  onClear?: () => void
  clearLabel?: string
  /** Figures: numeral face, tabular. */
  numeric?: boolean
  containerClassName?: string
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  {
    label,
    hint,
    error: errorProp,
    validate,
    validateOn,
    prefix,
    suffix,
    autosave,
    onClear,
    clearLabel,
    numeric = false,
    id,
    required,
    disabled,
    className,
    containerClassName,
    value,
    defaultValue,
    onChange,
    onBlur,
    ...rest
  },
  ref,
) {
  // The current text, controlled or not, for the field's own `validate`.
  const [draft, setDraft] = useState(() => (defaultValue === undefined || defaultValue === null ? '' : String(defaultValue)))
  const current = value === undefined || value === null ? draft : String(value)
  const validation = useFieldValidation(current, validate, { validateOn })
  const error = errorProp ?? validation.error
  const autoId = useId()
  const inputId = id ?? `tf-${autoId}`
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`
  const describedBy = error ? errorId : hint ? hintId : undefined
  const hasValue = value !== undefined && value !== null && String(value).length > 0
  return (
    <FieldFrame
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      labelAside={autosave}
      hintId={hintId}
      errorId={errorId}
      className={cn('group/field', containerClassName)}
    >
      <div className={fieldBoxClass({ error: Boolean(error), disabled })}>
        {prefix ? <span className="flex shrink-0 items-center text-body text-text-muted">{prefix}</span> : null}
        <input
          ref={ref}
          id={inputId}
          value={value}
          defaultValue={defaultValue}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            if (value === undefined) setDraft(event.target.value)
            onChange?.(event)
          }}
          onBlur={(event: FocusEvent<HTMLInputElement>) => {
            validation.onBlur()
            onBlur?.(event)
          }}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-full min-w-0 flex-1 bg-transparent text-body text-inherit outline-none placeholder:text-text-muted focus-visible:outline-none disabled:cursor-not-allowed',
            numeric && 'numerals',
            className,
          )}
          {...rest}
        />
        {suffix ? <span className="numerals flex shrink-0 items-center text-body text-text-muted">{suffix}</span> : null}
        {onClear && clearLabel && hasValue && !disabled ? (
          <button
            type="button"
            onClick={onClear}
            aria-label={clearLabel}
            className="-mr-3 inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-button text-text-muted hover:bg-state-hover active:bg-state-pressed"
          >
            <X aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
          </button>
        ) : null}
      </div>
    </FieldFrame>
  )
})
