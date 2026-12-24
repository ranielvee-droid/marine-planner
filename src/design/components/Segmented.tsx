import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { Check, ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'
import { CheckMark, SwapIcon } from './MotionGlyph'
import { layoutFor, type SegmentedLayout as Layout } from './segmentedLayout'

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
   * control reflows instead of clipping: a radio list (list rows with a trailing Check), never a lopsided grid.
   */
  fullWidth?: boolean
  disabled?: boolean
  className?: string
  /**
   * `default` (a choice in a form): the selected text segment leads with a Check. `track` (a view switch in a
   * bar): segments keep their own glyph. Both are a white pill with the chosen segment in the blue gradient.
   */
  appearance?: 'default' | 'track'
  /** Rich tier (tablets): the Check draws when a segment is chosen (default true). */
  animate?: boolean
}

/**
 * Radio-group semantics: one tab stop (roving tabindex on the checked segment); arrow keys move and
 * select, Home/End jump. Selected = the blue pill with a white label and, on text segments, a leading Check
 * (selection is never a fill alone). Icon-only segments keep their glyph. The `track`
 * appearance and the list fallback are described on their props.
 */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
  iconOnly = false,
  fullWidth = false,
  disabled = false,
  className,
  appearance = 'default',
  animate = true,
}: SegmentedProps<V>) {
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
      // The usable width is the content box: clientWidth still includes the track's padding.
      const style = getComputedStyle(group)
      const inner = group.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
      // The gaps between segments count too, and a list only goes back to a row with 4 px to spare,
      // so a box right at the fit width doesn't flip between the two on every measure.
      const gapPx = (parseFloat(getComputedStyle(group.ownerDocument.documentElement).fontSize) || 16) * 0.125 // gap-0.5 in row mode
      const gaps = Math.max(0, count - 1) * gapPx
      const avail = Math.max(0, inner - gaps)
      const need = Math.max(0, ...widths)
      setLayout((prev) => {
        const next = layoutFor(count, need, prev === 'list' ? avail - 4 : avail)
        return prev === next ? prev : next
      })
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
  const track = appearance === 'track' && mode === 'row'
  const segmentText = 'text-label'
  const measurer = adaptive ? (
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
  ) : null

  const list = mode === 'list'
  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-layout={mode}
      data-appearance={appearance}
      onKeyDown={onKeyDown}
      className={cn(
        'relative',
        list
          ? // Radio list: the same frame and padding as the row, so every option reads as one of a set
            // and the measured width is the same in both layouts.
            cn(
              'flex w-full flex-col rounded-[24px] border p-1',
              disabled ? 'border-border' : 'border-border bg-surface',
            )
          : cn(
              // A white pill; the chosen segment is the one blue pill in it.
              'gap-0.5 rounded-segmented border p-0.5',
              fullWidth ? 'flex w-full' : 'inline-flex w-fit max-w-full',
              disabled
                ? 'border-border bg-disabled-bg'
                : 'border-border bg-surface',
            ),
        className,
      )}
    >
      {measurer}
      {options.map((option, index) => {
        const checked = option.value === value
        const setRef = (node: HTMLButtonElement | null): void => {
          refs.current[index] = node
        }
        if (list) {
          // ListItem anatomy: 56 dp row, optional leading icon 24, body-lg title, trailing Check when
          // selected, 1 dp divider between rows. Selected per the grammar (selection fill, strong
          // accent-text title, Check).
          const Leading = option.icon
          return (
            <button
              key={option.value}
              ref={setRef}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={index === tabStop ? 0 : -1}
              disabled={disabled}
              onClick={() => select(option.value)}
              className={cn(
                'relative flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[20px] px-3 py-2 text-left transition-colors duration-(--duration-1) ease-out',
                index > 0 && 'mt-px before:absolute before:inset-x-3 before:-top-px before:h-px before:bg-divider',
                disabled
                  ? 'cursor-not-allowed text-disabled-fg'
                  : checked
                    ? 'bg-selection text-accent-text'
                    : 'text-text hover:bg-state-hover active:bg-state-pressed',
              )}
            >
              {Leading ? <Leading aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className={cn('shrink-0', !checked && !disabled && 'text-text-muted')} /> : null}
              <span className={cn('min-w-0 flex-1 text-body-lg break-words', checked && 'font-strong')}>{option.label}</span>
              <CheckMark shown={checked && !disabled} still={!animate} aria-hidden data-testid="segmented-check" size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
            </button>
          )
        }
        // Selected text segments lead with Check (it replaces the option glyph so the width holds);
        // icon-only segments, and the track look, keep their glyph (the blue pill carries the state).
        const Icon = checked && !iconOnly && !track && !disabled ? Check : option.icon
        return (
          <button
            key={option.value}
            ref={setRef}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={iconOnly ? option.label : undefined}
            title={iconOnly ? option.label : undefined}
            tabIndex={index === tabStop ? 0 : -1}
            disabled={disabled}
            onClick={() => select(option.value)}
            className={cn(
              'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[calc(var(--radius-segmented)-3px)] border font-strong transition-colors duration-(--duration-1) ease-out',
              segmentText,
              iconOnly ? 'min-w-12 justify-center' : 'px-3',
              !iconOnly && !fullWidth && 'min-w-22 justify-center',
              // Equal shares that may shrink below the content (the measurer decides when to reflow).
              fullWidth && 'min-w-0 flex-1 basis-0 justify-center text-center',
              disabled
                ? 'cursor-not-allowed border-transparent text-disabled-fg'
                : checked
                  ? 'surface-accent border-transparent bg-origin-border shadow-(--shadow-soft-raised-1)'
                  : 'border-transparent text-text-muted hover:bg-state-hover active:bg-state-pressed',
            )}
          >
            {/* Rich tier: the Check draws when a text segment is chosen. */}
            {Icon ? <SwapIcon icon={Icon} still={!animate} aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
            {iconOnly ? null : <span className="min-w-0 break-words">{option.label}</span>}
          </button>
        )
      })}
    </div>
  )
}
