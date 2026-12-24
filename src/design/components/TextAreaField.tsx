import { forwardRef, useId, type ReactNode, type TextareaHTMLAttributes } from 'react'

import { cn } from '../cn'
import { FieldFrame } from './Field'

export interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** The visible label above the box, always present (craft rule C11). */
  label: ReactNode
  hint?: ReactNode
  /** Names the problem and the fix. Sets aria-invalid and role=alert. */
  error?: ReactNode
  /** Right of the label: an AutosaveIndicator. */
  labelAside?: ReactNode
}

/** TextField for more than one line: the same frame and box, at least 3 lines high, resizable. */
export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(function TextAreaField({ label, hint, error, labelAside, id, required, rows = 4, className, ...rest }, ref) {
  const autoId = useId()
  const inputId = id ?? `ta-${autoId}`
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`
  return (
    <FieldFrame id={inputId} label={label} hint={hint} error={error} required={required} labelAside={labelAside} hintId={hintId} errorId={errorId} className="group/field">
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={cn(
          'w-full resize-y rounded-field border bg-surface-inset px-4 py-3 text-body text-text outline-none transition-colors duration-(--duration-1) ease-out placeholder:text-text-muted',
          rows > 3 ? 'min-h-28' : 'min-h-22',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
          error ? 'border-status-overdue-border shadow-[inset_0_0_0_1px_var(--color-status-overdue-border)]' : 'border-edge focus:border-accent focus:shadow-[inset_0_0_0_1px_var(--color-accent)]',
          className,
        )}
        {...rest}
      />
    </FieldFrame>
  )
})
