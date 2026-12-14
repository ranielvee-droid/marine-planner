import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent } from 'react'

import { haptics } from '@/data/platform/haptics'
import { useWindowClass } from '@/lib/layout'

import { cn } from '../cn'
import { Check, ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'
import { useChangedSinceMount, useRichMotion } from '../motionTier'
import { RollingFigures } from './RollingFigures'

export interface FilterPillProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string
  selected: boolean
  /** Set the label in the numeral face (offsets, counts). */
  numeric?: boolean
  /** Optional leading glyph (20); replaced by Check while selected. */
  icon?: LucideIcon
  /** Optional count after the label, in the numeral face ("Expired 3"). */
  count?: number
}

/**
 * One filter pill (DESIGN.md §7 "Tab / pill filters"): a 40 dp pill inside a 48 dp target, radius 9999,
 * label strong. At rest a raised key (lit face, 1 dp `edge`, raised-1); selected it stays pressed in: an
 * inset well with a 1 dp `accent` edge, `accent-text` and a leading Check, so the state is never colour
 * alone. Night keeps its 2 dp frames and the accent-muted fill. The caller sets the role / aria state.
 */
export const FilterPill = forwardRef<HTMLButtonElement, FilterPillProps>(function FilterPill(
  { label, selected, numeric = false, icon, count, type = 'button', className, ...rest },
  ref,
) {
  const Glyph = selected ? Check : icon
  // Rich tier: the Check draws when the pill is chosen (the leading glyph crossfades back when it is
  // not), and a changed count rolls digit by digit. Never on the first render.
  const rich = useRichMotion()
  const toggled = useChangedSinceMount(selected)
  const glyphMotion = rich && toggled ? (selected ? 'motion-check-draw' : 'motion-swap') : null
  return (
    <button ref={ref} type={type} data-press="sink" className={cn('group/pill flex min-h-12 cursor-pointer items-center', className)} {...rest}>
      <span
        className={cn(
          'inline-flex min-h-10 items-center gap-1.5 rounded-pill border px-4 text-label font-strong transition-colors duration-(--duration-1) ease-out night:border-2',
          selected
            ? // Chosen = pressed in and held there: an inset well with a 1 dp accent edge, accent-text and a Check.
              'border-accent bg-surface-inset text-accent-text shadow-(--shadow-soft-pressed) night:bg-accent-muted group-active/pill:bg-state-pressed'
            : // At rest a raised key; press cuts it to the inset well.
              'border-edge bg-surface-raised text-text shadow-(--shadow-soft-raised-1) group-hover/pill:bg-state-hover group-active/pill:bg-surface-inset group-active/pill:shadow-(--shadow-soft-pressed) night:border-border-strong night:bg-surface night:group-active/pill:bg-state-pressed',
        )}
      >
        {Glyph ? <Glyph aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className={glyphMotion ? cn('shrink-0', glyphMotion) : 'shrink-0'} /> : null}
        <span className={cn('whitespace-nowrap', numeric && 'numerals')}>{label}</span>
        {typeof count === 'number' ? (
          <>
            {' '}
            <span className="numerals" data-testid="pill-count">
              <RollingFigures text={String(count)} />
            </span>
          </>
        ) : null}
      </span>
    </button>
  )
})

export interface PillOption<V extends string = string> {
  value: V
  label: string
  numeric?: boolean
  icon?: LucideIcon
  /** Matches for this filter, shown in mono after the label. */
  count?: number
}

interface PillGroupBase<V extends string> {
  options: readonly PillOption<V>[]
  /** Accessible name of the group (ignored when labelledBy is set). */
  label: string
  labelledBy?: string
  className?: string
  testId?: string
  /**
   * wrap (default): pills wrap onto more lines. scroll: one line that scrolls sideways, with a fade on the
   * edge that hides more pills. auto: scroll on compact windows (phone), wrap from medium up (tablet).
   */
  layout?: 'wrap' | 'scroll' | 'auto'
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
  const { options, label, labelledBy, className, testId, layout = 'wrap' } = props
  const windowClass = useWindowClass()
  const scroll = layout === 'scroll' || (layout === 'auto' && windowClass === 'compact')
  const [edges, setEdges] = useState<{ start: boolean; end: boolean }>({ start: false, end: false })
  const rowRef = useRef<HTMLDivElement>(null)
  const measure = (): void => {
    const row = rowRef.current
    if (!row) return
    const start = row.scrollLeft > 1
    const end = row.scrollLeft + row.clientWidth < row.scrollWidth - 1
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
  }
  useEffect(() => {
    if (!scroll) return
    measure()
    const row = rowRef.current
    if (!row || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => measure())
    observer.observe(row)
    return () => observer.disconnect()
  })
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
      ref={rowRef}
      role={props.multiple ? 'group' : 'radiogroup'}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      onScroll={scroll ? measure : undefined}
      data-layout={scroll ? 'scroll' : 'wrap'}
      className={cn('flex gap-2', scroll ? '-mx-1 -my-2 flex-nowrap overflow-x-auto overscroll-x-contain px-1 py-2 [scrollbar-width:none]' : 'flex-wrap', className)}
      style={scroll ? fadeMask(edges.start, edges.end) : undefined}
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
            count={option.count}
            selected={selected}
            className={scroll ? 'shrink-0' : undefined}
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

/** Fade width at a scrolling edge that hides more pills. */
const FADE_PX = 24

/**
 * A mask (alpha only, no colour is drawn, so Night stays red-only) that fades the row out at an edge
 * where more pills are hidden: a cue that the row scrolls, without a gradient of light.
 */
function fadeMask(start: boolean, end: boolean): CSSProperties | undefined {
  if (!start && !end) return undefined
  const image = `linear-gradient(to right, ${start ? 'transparent' : 'black'} 0, black ${start ? FADE_PX : 0}px, black calc(100% - ${end ? FADE_PX : 0}px), ${end ? 'transparent' : 'black'} 100%)`
  return { maskImage: image, WebkitMaskImage: image }
}

export type FilterChipGroupProps<V extends string = string> = PillGroupProps<V>

/**
 * The register's filter row (DESIGN.md §7 "Tab / pill filters"): FilterPills with counts in mono, single
 * choice (radiogroup) or several (toggle buttons, `multiple`). Scrolls sideways on phones with a fade on
 * the hidden edge, wraps on tablets. Same API as PillGroup, with `layout` defaulting to `auto`.
 */
export function FilterChipGroup<V extends string>(props: FilterChipGroupProps<V>) {
  return <PillGroup {...props} layout={props.layout ?? 'auto'} />
}
