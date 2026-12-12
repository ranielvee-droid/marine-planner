import { useRef, type KeyboardEvent } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'

export interface SegmentedOption<V extends string = string> {
  value: V
  label: string
  icon?: LucideIcon
}

export interface SegmentedProps<V extends string = string> {
  options: readonly SegmentedOption<V>[]
  value: V
  onChange: (value: V) => void
  /** Accessible name of the group. */
  label: string
  /** Icon-only segments (48 x 48) with the label as aria-label. Phone app bar. */
  iconOnly?: boolean
  /** Stretch segments to fill the width. */
  fullWidth?: boolean
  disabled?: boolean
  className?: string
}

/**
 * Radio-group semantics: one tab stop (roving tabindex on the checked segment); arrow keys move and
 * select, Home/End jump. Selected = accent-muted fill + accent-text + 2 dp inner accent border.
 */
export function Segmented<V extends string>({ options, value, onChange, label, iconOnly = false, fullWidth = false, disabled = false, className }: SegmentedProps<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const select = (next: V, focusIndex?: number): void => {
    if (disabled) return
    if (next !== value) {
      void haptics.selection()
      onChange(next)
    }
    if (focusIndex !== undefined) refs.current[focusIndex]?.focus()
  }
  const checkedIndex = options.findIndex((option) => option.value === value)
  // One tab stop: the checked segment, or the first one when nothing (or an unknown value) is checked.
  const tabStop = checkedIndex >= 0 ? checkedIndex : 0
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled) return
    const index = checkedIndex
    const last = options.length - 1
    let next: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index >= last ? 0 : index + 1
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index <= 0 ? last : index - 1
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = last
    if (next === null) return
    event.preventDefault()
    const option = options[next]
    if (option) select(option.value, next)
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
      className={cn(
        'rounded-segmented border-2',
        fullWidth ? 'flex w-full' : 'inline-flex w-fit max-w-full',
        disabled ? 'border-border bg-disabled-bg' : 'border-border-strong bg-surface',
        className,
      )}
    >
      {options.map((option, index) => {
        const checked = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={iconOnly ? option.label : undefined}
            title={iconOnly ? option.label : undefined}
            tabIndex={index === tabStop ? 0 : -1}
            disabled={disabled}
            onClick={() => select(option.value)}
            className={cn(
              'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[calc(var(--radius-segmented)-2px)] text-label font-strong transition-colors duration-(--duration-1) ease-out',
              iconOnly ? 'min-w-12' : 'min-w-22 px-3',
              fullWidth && 'flex-1',
              disabled
                ? 'cursor-not-allowed text-disabled-fg'
                : checked
                  ? 'bg-accent-muted text-accent-text ring-2 ring-accent ring-inset'
                  : 'text-text-muted hover:bg-state-hover active:bg-state-pressed',
            )}
          >
            {Icon ? <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
            {iconOnly ? null : <span>{option.label}</span>}
          </button>
        )
      })}
    </div>
  )
}
