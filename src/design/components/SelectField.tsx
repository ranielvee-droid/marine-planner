import { forwardRef, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { Check, ChevronDown, ICON_SIZES, ICON_STROKE } from '../icons'
import { FieldFrame } from './Field'
import { fieldBoxClass } from './styles'
import { Sheet } from './Sheet'

export interface SelectOption<V extends string = string> {
  value: V
  label: string
  description?: string
}

export interface SelectFieldProps<V extends string = string> {
  label: string
  options: readonly SelectOption<V>[]
  value: V | null
  onChange: (value: V) => void
  /** Shown in the box when nothing is chosen (text-muted, never replaces the label). */
  placeholder?: string
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  disabled?: boolean
  autosave?: ReactNode
  /** Sheet title; defaults to the label. */
  sheetTitle?: string
  id?: string
  className?: string
}

/**
 * Select without the native <select> (its popup is white and ignores tokens: DESIGN.md bans it).
 * The 56 dp field opens a Sheet (bottom on phone, centred on tablet) with one radio row per option.
 * Choosing closes the sheet and returns focus to the field.
 */
function SelectFieldInner<V extends string>(
  { label, options, value, onChange, placeholder, hint, error, required, disabled, autosave, sheetTitle, id, className }: SelectFieldProps<V>,
  ref: React.ForwardedRef<HTMLButtonElement>,
) {
  const autoId = useId()
  const fieldId = id ?? `sf-${autoId}`
  const labelId = `${fieldId}-label`
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`
  const [open, setOpen] = useState(false)
  const selected = options.find((option) => option.value === value) ?? null
  const groupRef = useRef<HTMLDivElement>(null)
  // Focus lands on the chosen option (or the first) when the sheet opens, not on the close button.
  const initialRef = useRef<HTMLButtonElement>(null)
  const tabStop = Math.max(0, options.findIndex((option) => option.value === value))

  const choose = (next: V): void => {
    if (next !== value) void haptics.selection()
    onChange(next)
    setOpen(false)
  }

  const onGroupKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const items = Array.from(groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])
    const index = items.findIndex((item) => item === document.activeElement)
    let next = index
    if (event.key === 'ArrowDown') next = (index + 1) % items.length
    if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = items.length - 1
    items[next]?.focus()
  }

  return (
    <>
      <FieldFrame
        id={fieldId}
        label={label}
        labelAs="span"
        labelId={labelId}
        hint={hint}
        error={error}
        required={required}
        labelAside={autosave}
        hintId={hintId}
        errorId={errorId}
        className={cn('group/field', className)}
      >
        <button
          ref={ref}
          id={fieldId}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={`${labelId} ${fieldId}-value`}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          aria-invalid={error ? true : undefined}
          onClick={() => setOpen(true)}
          className={cn(fieldBoxClass({ error: Boolean(error), disabled }), 'cursor-pointer text-left', !disabled && 'hover:bg-state-hover')}
        >
          <span id={`${fieldId}-value`} className={cn('min-w-0 flex-1 truncate text-body', selected ? 'text-inherit' : 'text-text-muted')}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
        </button>
      </FieldFrame>
      <Sheet open={open} onClose={() => setOpen(false)} title={sheetTitle ?? label} initialFocusRef={initialRef}>
        <div ref={groupRef} role="radiogroup" aria-label={sheetTitle ?? label} onKeyDown={onGroupKey} className="-mx-2 flex flex-col gap-1 pb-2">
          {options.map((option, index) => {
            const isSelected = option.value === value
            return (
              <button
                key={option.value}
                ref={index === tabStop ? initialRef : undefined}
                type="button"
                role="radio"
                aria-checked={isSelected}
                tabIndex={index === tabStop ? 0 : -1}
                onClick={() => choose(option.value)}
                className={cn(
                  'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-button px-3 py-2 text-left transition-colors duration-(--duration-1)',
                  isSelected
                    ? 'bg-selection text-accent-text night:ring-2 night:ring-inset night:ring-selection-edge'
                    : 'text-text hover:bg-state-hover active:bg-state-pressed',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-body-lg', isSelected && 'font-strong')}>{option.label}</span>
                  {option.description ? <span className="block text-label text-text-muted">{option.description}</span> : null}
                </span>
                {isSelected ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
              </button>
            )
          })}
        </div>
      </Sheet>
    </>
  )
}

export const SelectField = forwardRef(SelectFieldInner) as <V extends string = string>(
  props: SelectFieldProps<V> & { ref?: React.ForwardedRef<HTMLButtonElement> },
) => ReturnType<typeof SelectFieldInner>
