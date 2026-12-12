import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, X } from '../icons'
import { FieldFrame } from './Field'
import { fieldBoxClass } from './styles'

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  label: ReactNode
  hint?: ReactNode
  /** Names the problem and the fix. Sets aria-invalid and role=alert. */
  error?: ReactNode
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
  { label, hint, error, prefix, suffix, autosave, onClear, clearLabel, numeric = false, id, required, disabled, className, containerClassName, value, ...rest },
  ref,
) {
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
