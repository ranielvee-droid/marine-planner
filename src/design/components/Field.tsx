import type { ReactNode } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, TriangleAlert } from '../icons'

export interface FieldFrameProps {
  id: string
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  /** Right of the label: an AutosaveIndicator or a short meta. */
  labelAside?: ReactNode
  hintId: string
  errorId: string
  className?: string
  children: ReactNode
  /** Render the label as a <span> (for controls that label themselves with aria-labelledby). */
  labelAs?: 'label' | 'span'
  labelId?: string
}

/** Label above, control, then helper or error below (DESIGN.md §7 text field). */
export function FieldFrame({ id, label, hint, error, required, labelAside, hintId, errorId, className, children, labelAs = 'label', labelId }: FieldFrameProps) {
  const LabelTag = labelAs
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <div className="flex min-h-5 items-end justify-between gap-3">
        <LabelTag
          id={labelId}
          {...(LabelTag === 'label' ? { htmlFor: id } : {})}
          className="text-label font-strong text-text-muted group-focus-within/field:text-text"
        >
          {label}
          {required ? (
            <span aria-hidden className="ml-0.5 text-text-muted">
              *
            </span>
          ) : null}
        </LabelTag>
        {labelAside ? <div className="flex h-5 shrink-0 items-center">{labelAside}</div> : null}
      </div>
      {children}
      {error ? (
        <p id={errorId} role="alert" className="flex items-start gap-1.5 text-label font-strong text-status-overdue-fg">
          <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-0 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={hintId} className="text-label text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** The 56 dp box: 2 dp border-strong, accent on focus, overdue border on error. */
export function fieldBoxClass(opts: { error?: boolean; disabled?: boolean }): string {
  return cn(
    'flex h-14 min-h-14 w-full items-center gap-2 rounded-field border-2 px-4 transition-colors duration-(--duration-1) ease-out',
    opts.disabled
      ? 'border-border bg-disabled-bg text-disabled-fg'
      : opts.error
        ? 'border-status-overdue-border bg-surface text-text'
        : 'border-border-strong bg-surface text-text focus-within:border-accent',
    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring',
  )
}
