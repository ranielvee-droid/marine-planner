import { useId, type ReactNode } from 'react'

import { cn } from '@/design/cn'
import { FieldFrame } from '@/design/components/Field'
import { fieldBoxClass } from '@/design/components/styles'

export interface NotesFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  error?: string
  rows?: number
  maxLength?: number
  /** Beside the label (an autosave indicator). */
  aside?: ReactNode
  'data-testid'?: string
}

/** A multi-line field in the kit's inset well (the kit has no textarea of its own). */
export function NotesField({ label, value, onChange, hint, error, rows = 3, maxLength = 2000, aside, 'data-testid': testId }: NotesFieldProps) {
  const id = useId()
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} hintId={`${id}-hint`} errorId={`${id}-error`} labelAside={aside} className="group/field">
      <div className={cn(fieldBoxClass({ error: Boolean(error) }), 'h-auto items-stretch py-3')}>
        <textarea
          id={id}
          data-testid={testId}
          value={value}
          rows={rows}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className="min-h-18 w-full resize-y night:resize-none bg-transparent text-body text-inherit outline-none placeholder:text-text-muted focus-visible:outline-none"
        />
      </div>
    </FieldFrame>
  )
}
