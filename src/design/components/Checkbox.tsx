import { forwardRef, useEffect, useId, useImperativeHandle, useRef, type InputHTMLAttributes, type ReactNode } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, Minus, TriangleAlert } from '../icons'
import { useErrorShake } from '../motionHooks'
import { CheckMark } from './MotionGlyph'

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'size'> {
  label: ReactNode
  description?: ReactNode
  /** Trailing meta (mono timestamp "14:05", a chip). */
  meta?: ReactNode
  checked: boolean
  indeterminate?: boolean
  onChange: (checked: boolean) => void
  error?: ReactNode
}

/**
 * Checklist row: the whole >= 56 dp row toggles. 24 box, radius 4, 2 dp border-strong;
 * checked = accent fill + on-accent Check (Night: a bright red box with a black check). No strikethrough.
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, meta, checked, indeterminate = false, onChange, error, disabled, id, className, ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? `cb-${autoId}`
  const inner = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => inner.current as HTMLInputElement)
  useEffect(() => {
    if (inner.current) inner.current.indeterminate = indeterminate
  }, [indeterminate])
  const on = checked || indeterminate
  // Rich tier: a newly shown error (a skipped required item) shakes the row.
  const shakeRef = useErrorShake<HTMLDivElement>(error)
  return (
    <div ref={shakeRef} className={cn('flex flex-col', className)}>
      <label
        htmlFor={inputId}
        className={cn(
          'group flex min-h-14 items-center gap-3 rounded-button px-3 py-2 transition-colors duration-(--duration-1) ease-out',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-state-hover active:bg-state-pressed',
        )}
      >
        <input
          ref={inner}
          id={inputId}
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : description ? `${inputId}-desc` : undefined}
          onChange={(event) => {
            void haptics.selection()
            onChange(event.target.checked)
          }}
          {...rest}
        />
        <span
          aria-hidden
          className={cn(
            'inline-flex size-6 shrink-0 items-center justify-center rounded-checkbox border-2 transition-colors duration-(--duration-1)',
            'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus-ring',
            disabled
              ? 'border-border bg-disabled-bg text-disabled-fg'
              : on
                ? 'border-accent bg-accent text-on-accent'
                : error
                  ? 'border-status-overdue-border bg-surface'
                  : 'border-border-strong bg-surface',
          )}
        >
          {indeterminate ? <Minus size={ICON_SIZES.sm} strokeWidth={3} /> : null}
          {/* Always mounted, so it knows when the box was ticked after the screen opened (rich tier
              draws it then; a box that opens ticked just shows its check). */}
          <CheckMark shown={checked && !indeterminate} size={ICON_SIZES.sm} strokeWidth={3} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block text-body-lg', disabled ? 'text-disabled-fg' : 'text-text')}>{label}</span>
          {description ? (
            <span id={`${inputId}-desc`} className={cn('block text-label', disabled ? 'text-disabled-fg' : 'text-text-muted')}>
              {description}
            </span>
          ) : null}
        </span>
        {meta ? <span className="numerals shrink-0 text-label text-text-muted">{meta}</span> : null}
      </label>
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="flex items-start gap-1.5 px-3 pb-2 text-label font-strong text-status-overdue-fg">
          <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  )
})
