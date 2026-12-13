import { forwardRef, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { Check, ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'

export interface FilterPillProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string
  selected: boolean
  /** Set the label in the numeral face (offsets, counts). */
  numeric?: boolean
  /** Optional leading glyph (20); replaced by Check while selected. */
  icon?: LucideIcon
}

/**
 * One filter pill (DESIGN.md §7 "Tab / pill filters"): a 40 dp pill inside a 48 dp target, radius 9999,
 * label strong, 2 dp border-strong frame. Selected: accent-muted fill, accent-text, a leading Check and a
 * 2 dp accent frame, so the state is never colour alone. The caller sets the role / aria state.
 */
export const FilterPill = forwardRef<HTMLButtonElement, FilterPillProps>(function FilterPill(
  { label, selected, numeric = false, icon, type = 'button', className, ...rest },
  ref,
) {
  const Glyph = selected ? Check : icon
  return (
    <button ref={ref} type={type} className={cn('group/pill flex min-h-12 cursor-pointer items-center', className)} {...rest}>
      <span
        className={cn(
          'inline-flex min-h-10 items-center gap-1.5 rounded-pill border-2 px-4 text-label font-strong transition-colors duration-(--duration-1) ease-out',
          selected
            ? 'border-accent bg-accent-muted text-accent-text group-active/pill:bg-accent-muted-pressed'
            : 'border-border-strong bg-surface text-text group-hover/pill:bg-state-hover group-active/pill:bg-state-pressed',
        )}
      >
        {Glyph ? <Glyph aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
        <span className={cn(numeric && 'numerals')}>{label}</span>
      </span>
    </button>
  )
})

export interface PillOption<V extends string = string> {
  value: V
  label: string
  numeric?: boolean
  icon?: LucideIcon
}

interface PillGroupBase<V extends string> {
  options: readonly PillOption<V>[]
  /** Accessible name of the group (ignored when labelledBy is set). */
  label: string
  labelledBy?: string
  className?: string
  testId?: string
}

export interface SinglePillGroupProps<V extends string = string> extends PillGroupBase<V> {
  multiple?: false
  /** The selected value; a value matching no pill leaves every pill unselected. */
  value: V
  onChange: (value: V) => void
}

export interface MultiPillGroupProps<V extends string = string> extends PillGroupBase<V> {
  multiple: true
  value: readonly V[]
  onChange: (value: V[]) => void
}

export type PillGroupProps<V extends string = string> = SinglePillGroupProps<V> | MultiPillGroupProps<V>

/**
 * A wrapping row of FilterPills, 8 dp apart, with one tab stop (roving tabindex).
 * Single choice = radiogroup: arrow keys move and select, Home/End jump.
 * Multiple = group of toggle buttons (`aria-pressed`): arrow keys move focus, Space/Enter toggle.
 */
export function PillGroup<V extends string>(props: PillGroupProps<V>) {
  const { options, label, labelledBy, className, testId } = props
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const isSelected = (value: V): boolean => (props.multiple ? props.value.includes(value) : props.value === value)
  const checkedIndex = props.multiple ? -1 : options.findIndex((option) => option.value === props.value)
  const [focusIndex, setFocusIndex] = useState(0)
  const tabStop = props.multiple ? Math.min(focusIndex, Math.max(0, options.length - 1)) : checkedIndex >= 0 ? checkedIndex : 0

  const choose = (value: V): void => {
    if (props.multiple) {
      void haptics.selection()
      props.onChange(props.value.includes(value) ? props.value.filter((v) => v !== value) : [...props.value, value])
    } else if (props.value !== value) {
      void haptics.selection()
      props.onChange(value)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const last = options.length - 1
    const from = props.multiple ? tabStop : checkedIndex
    let next: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = from >= last ? 0 : from + 1
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = from <= 0 ? last : from - 1
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = last
    if (next === null) return
    event.preventDefault()
    const option = options[next]
    if (!option) return
    if (props.multiple) setFocusIndex(next)
    else choose(option.value)
    refs.current[next]?.focus()
  }

  return (
    <div
      role={props.multiple ? 'group' : 'radiogroup'}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className={cn('flex flex-wrap gap-2', className)}
      data-testid={testId}
    >
      {options.map((option, index) => {
        const selected = isSelected(option.value)
        return (
          <FilterPill
            key={option.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            label={option.label}
            numeric={option.numeric}
            icon={option.icon}
            selected={selected}
            role={props.multiple ? undefined : 'radio'}
            aria-checked={props.multiple ? undefined : selected}
            aria-pressed={props.multiple ? selected : undefined}
            tabIndex={index === tabStop ? 0 : -1}
            onFocus={props.multiple ? () => setFocusIndex(index) : undefined}
            onClick={() => choose(option.value)}
          />
        )
      })}
    </div>
  )
}
