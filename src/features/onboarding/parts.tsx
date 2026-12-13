import { forwardRef, type ReactNode } from 'react'

import { PillGroup, TextField, type TextFieldProps } from '@/design/components'
import { Calendar, ICON_SIZES, ICON_STROKE, type LucideIcon } from '@/design/icons'

import { maskYmdInput } from './model'
import { FIELD_ATTR } from './stepProps'


export function StepHeader({ title, intro, id }: { title: string; intro?: ReactNode; id?: string }) {
  return (
    <header className="flex flex-col gap-2">
      <h2 id={id} tabIndex={-1} className="text-headline font-strong text-balance text-text outline-none">
        {title}
      </h2>
      {intro ? <p className="max-w-[68ch] text-body text-text-muted">{intro}</p> : null}
    </header>
  )
}

/** A short explanatory row: icon in a 40 slot, a title and one sentence. Not interactive. */
export function FactRow({ icon: Icon, title, body }: { icon: LucideIcon; title: ReactNode; body?: ReactNode }) {
  return (
    <li className="flex items-start gap-4 py-3">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-accent-muted text-accent-text">
        <Icon size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 pt-1.5">
        <span className={body ? 'text-body-lg font-strong text-text' : 'text-body text-text'}>{title}</span>
        {body ? <span className="text-body text-text-muted">{body}</span> : null}
      </span>
    </li>
  )
}

export interface SuggestionPillsProps {
  label: string
  options: readonly { value: string; label: string }[]
  value: string
  onPick: (value: string) => void
  numeric?: boolean
}

/**
 * Filter-pill row (DESIGN.md §7 pills, the kit's PillGroup) that fills a field: a single-choice group
 * whose selected pill is the one matching the field's current value (none when the value was typed).
 */
export function SuggestionPills({ label, options, value, onPick, numeric = false }: SuggestionPillsProps) {
  return <PillGroup label={label} options={options.map((option) => ({ ...option, numeric }))} value={value} onChange={onPick} />
}

export interface DateFieldProps extends Omit<TextFieldProps, 'value' | 'onChange' | 'prefix' | 'numeric' | 'inputMode'> {
  value: string
  onValueChange: (value: string) => void
}

/**
 * Date entry without the native date input (banned by DESIGN.md): typed as digits on the numeric
 * keypad and shown as YYYY-MM-DD in the numeral face, with the Calendar glyph.
 */
export const DateField = forwardRef<HTMLInputElement, DateFieldProps>(function DateField({ value, onValueChange, ...rest }, ref) {
  return (
    <TextField
      ref={ref}
      {...FIELD_ATTR}
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
      maxLength={10}
      numeric
      value={value}
      prefix={<Calendar aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />}
      onChange={(event) => onValueChange(maskYmdInput(event.target.value))}
    />
  )
})
