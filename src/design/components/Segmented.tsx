import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { Check, ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'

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
  /**
   * Stretch segments to fill the width (equal shares). When the longest label cannot fit its share, the
   * control reflows instead of clipping: a 2-column grid for four or more options, else a stacked list.
   */
  fullWidth?: boolean
  disabled?: boolean
  className?: string
}

type Layout = 'row' | 'grid' | 'stack'

/**
 * Picks the layout from measured widths: `need` is the widest segment at its natural size (selected look,
 * strong weight, Check slot), `avail` the group's inner width. Measured in px, so 130 % / 200 % root font
 * and longer translations are handled the same way.
 */
function layoutFor(count: number, need: number, avail: number): Layout {
  if (need <= 0 || avail <= 0) return 'row'
  if (need * count <= avail + 1) return 'row'
  if (count >= 4 && need * 2 <= avail + 1) return 'grid'
  return 'stack'
}

/**
 * Radio-group semantics: one tab stop (roving tabindex on the checked segment); arrow keys move and
 * select, Home/End jump. Selected = accent-muted fill + accent-text + strong weight + a leading Check +
 * 2 dp inner accent edge in every theme (Night rule 7: selection is never a fill alone). Icon-only
 * segments keep their glyph; the edge and fill carry the state there.
 */
export function Segmented<V extends string>({ options, value, onChange, label, iconOnly = false, fullWidth = false, disabled = false, className }: SegmentedProps<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const groupRef = useRef<HTMLDivElement | null>(null)
  const measureRef = useRef<HTMLDivElement | null>(null)
  const [layout, setLayout] = useState<Layout>('row')
  const adaptive = fullWidth && !iconOnly
  const count = options.length
  // Re-measure when the labels change (language switch), not on every render of a caller's inline array.
  const labelsKey = options.map((option) => option.label).join('\u0000')

  useLayoutEffect(() => {
    if (!adaptive) return
    const group = groupRef.current
    const measure = measureRef.current
    if (!group || !measure) return
    const update = (): void => {
      const widths = Array.from(measure.children, (child) => (child as HTMLElement).getBoundingClientRect().width)
      const next = layoutFor(count, Math.max(0, ...widths), group.clientWidth)
      setLayout((prev) => (prev === next ? prev : next))
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(group)
    observer.observe(measure)
    return () => observer.disconnect()
  }, [adaptive, count, labelsKey])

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

  const mode: Layout = adaptive ? layout : 'row'
  const segmentText = 'text-label'
  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-layout={mode}
      onKeyDown={onKeyDown}
      className={cn(
        'relative rounded-segmented border-2',
        !fullWidth && 'inline-flex w-fit max-w-full',
        fullWidth && mode === 'row' && 'flex w-full',
        mode === 'grid' && 'grid w-full grid-cols-2',
        mode === 'stack' && 'flex w-full flex-col',
        disabled ? 'border-border bg-disabled-bg' : 'border-border-strong bg-surface',
        className,
      )}
    >
      {adaptive ? (
        // Invisible twin of every segment at its natural width in the selected look, for layoutFor().
        // The clipping box keeps the wide twin from adding scrollable overflow to any ancestor.
        <div aria-hidden className="pointer-events-none invisible absolute inset-0 overflow-hidden">
          <div ref={measureRef} className="flex w-max">
            {options.map((option) => (
              <span key={option.value} className={cn('inline-flex shrink-0 items-center gap-2 px-3 font-strong whitespace-nowrap', segmentText)}>
                <span className="size-5 shrink-0" />
                <span>{option.label}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {options.map((option, index) => {
        const checked = option.value === value
        // Selected text segments lead with Check (it replaces the option glyph so the width holds);
        // icon-only segments keep their glyph, since it is their only visible name.
        const Icon = checked && !iconOnly && !disabled ? Check : option.icon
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
              'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[calc(var(--radius-segmented)-2px)] transition-colors duration-(--duration-1) ease-out',
              segmentText,
              iconOnly ? 'min-w-12 justify-center' : 'px-3',
              !iconOnly && !fullWidth && 'min-w-22 justify-center',
              // Equal shares that may shrink below the content (the measurer decides when to reflow).
              fullWidth && mode === 'row' && 'min-w-0 flex-1 basis-0 justify-center text-center',
              mode === 'grid' && 'min-w-0 justify-center text-center',
              mode === 'stack' && 'w-full justify-start px-4 text-left',
              'font-strong',
              disabled
                ? 'cursor-not-allowed text-disabled-fg'
                : checked
                  ? 'bg-accent-muted text-accent-text ring-2 ring-accent ring-inset'
                  : 'text-text-muted hover:bg-state-hover active:bg-state-pressed',
            )}
          >
            {Icon ? <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" /> : !iconOnly && mode === 'stack' ? <span aria-hidden className="size-5 shrink-0" /> : null}
            {iconOnly ? null : <span className="min-w-0 break-words">{option.label}</span>}
          </button>
        )
      })}
    </div>
  )
}
