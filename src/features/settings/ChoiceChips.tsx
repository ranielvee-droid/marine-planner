import { useRef, type KeyboardEvent } from 'react'

import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { Check, ICON_STROKE } from '@/design/icons'

export interface ChoiceChip {
  value: string
  label: string
  /** Set the label in the numeral face (offsets, counts). */
  numeric?: boolean
}

interface BaseProps {
  options: readonly ChoiceChip[]
  /** Accessible name of the group. */
  label: string
  labelledBy?: string
  className?: string
  testId?: string
}

export interface SingleChoiceChipsProps extends BaseProps {
  multiple?: false
  value: string
  onChange: (value: string) => void
}

export interface MultiChoiceChipsProps extends BaseProps {
  multiple: true
  value: readonly string[]
  onChange: (value: string[]) => void
}

export type ChoiceChipsProps = SingleChoiceChipsProps | MultiChoiceChipsProps

/**
 * Pill chips that wrap (DESIGN.md "Tab / pill filters"): 40 dp pills with a 48 dp target, 8 apart.
 * Single choice = radiogroup with arrow keys; multiple = toggle buttons (`aria-pressed`).
 * Selected: accent-muted fill, accent-text, Check 16 and a 2 dp accent frame, never colour alone.
 */
export function ChoiceChips(props: ChoiceChipsProps) {
  const { options, label, labelledBy, className, testId } = props
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const isSelected = (value: string): boolean => (props.multiple ? props.value.includes(value) : props.value === value)

  const choose = (value: string): void => {
    void haptics.selection()
    if (props.multiple) {
      const next = props.value.includes(value) ? props.value.filter((v) => v !== value) : [...props.value, value]
      props.onChange(next)
    } else if (props.value !== value) {
      props.onChange(value)
    }
  }

  const checkedIndex = props.multiple ? -1 : options.findIndex((o) => o.value === props.value)
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (props.multiple) return
    const last = options.length - 1
    let next: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = checkedIndex >= last ? 0 : checkedIndex + 1
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = checkedIndex <= 0 ? last : checkedIndex - 1
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = last
    if (next === null) return
    event.preventDefault()
    const option = options[next]
    if (!option) return
    choose(option.value)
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
        const tabStop = props.multiple || index === (checkedIndex >= 0 ? checkedIndex : 0)
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role={props.multiple ? undefined : 'radio'}
            aria-checked={props.multiple ? undefined : selected}
            aria-pressed={props.multiple ? selected : undefined}
            tabIndex={tabStop ? 0 : -1}
            onClick={() => choose(option.value)}
            className="group/chip flex min-h-12 cursor-pointer items-center"
          >
            <span
              className={cn(
                'inline-flex min-h-10 items-center gap-1.5 rounded-pill border-2 px-4 text-label font-strong transition-colors duration-(--duration-1) ease-out',
                selected
                  ? 'border-accent bg-accent-muted text-accent-text group-active/chip:bg-accent-muted-pressed'
                  : 'border-border-strong bg-surface text-text group-hover/chip:bg-state-hover group-active/chip:bg-state-pressed',
              )}
            >
              {selected ? <Check aria-hidden size={16} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
              <span className={cn(option.numeric && 'numerals')}>{option.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

