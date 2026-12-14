import { forwardRef, useRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { Check, ICON_SIZES, ICON_STROKE } from '../icons'

export interface RadioCardProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'title'> {
  title: ReactNode
  /** One line under the title (times in the numeral face are the caller's markup). */
  description?: ReactNode
  checked: boolean
}

/**
 * A choice drawn as a card row (>= 64 dp): title body-lg, one muted line, trailing Check 20 when chosen.
 * At rest a raised key; selected it stays pressed in (an inset well, `accent` 1 dp edge), accent-text title
 * at strong weight, Check; in Night the `selection` fill and the 2 dp inset `selection-edge`. Use inside
 * RadioCardGroup.
 */
export const RadioCard = forwardRef<HTMLButtonElement, RadioCardProps>(function RadioCard({ title, description, checked, type = 'button', className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      role="radio"
      aria-checked={checked}
      data-press="sink"
      className={cn(
        // A raised key with a 1 dp control `edge` (soft-surface.md §6); chosen, it stays pressed in: an inset
        // well with a 1 dp `accent` edge. Night keeps its 2 dp frames and the selection fill + edge.
        'flex min-h-16 cursor-pointer items-center gap-3 rounded-card border px-4 py-2 text-left transition-colors duration-(--duration-1) ease-out night:border-2',
        checked
          ? 'border-accent bg-surface-inset shadow-(--shadow-soft-pressed) night:bg-selection night:ring-2 night:ring-selection-edge night:ring-inset'
          : 'border-edge bg-surface-raised shadow-(--shadow-soft-raised-1) hover:shadow-(--shadow-soft-raised-2) active:bg-surface-inset active:shadow-(--shadow-soft-pressed) night:border-border-strong night:bg-surface night:hover:bg-state-hover night:active:bg-state-pressed',
        className,
      )}
      {...rest}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn('text-body-lg', checked ? 'font-strong text-accent-text' : 'text-text')}>{title}</span>
        {description ? <span className="text-label text-text-muted">{description}</span> : null}
      </span>
      {checked ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-accent-text" /> : null}
    </button>
  )
})

export interface RadioCardOption<V extends string = string> {
  value: V
  title: ReactNode
  description?: ReactNode
}

export interface RadioCardGroupProps<V extends string = string> {
  options: readonly RadioCardOption<V>[]
  value: V
  onChange: (value: V) => void
  /** Accessible name of the group. */
  label: string
  /** Layout classes for the grid (default: one column, 8 apart). */
  className?: string
}

/** A radiogroup of RadioCards with one tab stop: arrow keys move and select, Home/End jump. */
export function RadioCardGroup<V extends string>({ options, value, onChange, label, className }: RadioCardGroupProps<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const found = options.findIndex((option) => option.value === value)
  const checkedIndex = Math.max(0, found)
  const select = (next: V): void => {
    if (next !== value) void haptics.selection()
    onChange(next)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const last = options.length - 1
    let next: number | null = null
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = checkedIndex >= last ? 0 : checkedIndex + 1
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = checkedIndex <= 0 ? last : checkedIndex - 1
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = last
    if (next === null) return
    event.preventDefault()
    const option = options[next]
    if (!option) return
    select(option.value)
    refs.current[next]?.focus()
  }
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={cn('grid grid-cols-1 gap-2', className)}>
      {options.map((option, index) => (
        <RadioCard
          key={option.value}
          ref={(node) => {
            refs.current[index] = node
          }}
          title={option.title}
          description={option.description}
          checked={option.value === value}
          tabIndex={index === checkedIndex ? 0 : -1}
          onClick={() => select(option.value)}
        />
      ))}
    </div>
  )
}
