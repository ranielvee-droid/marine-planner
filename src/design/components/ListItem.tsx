import { Children, Fragment, forwardRef, isValidElement, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'

import { cn } from '../cn'
import { ChevronRight, ICON_SIZES, ICON_STROKE, Check, type LucideIcon } from '../icons'

export interface ListItemProps extends Omit<HTMLAttributes<HTMLLIElement>, 'title'> {
  leadingIcon?: LucideIcon
  /** Custom leading node (avatar, StatusDot) instead of an icon. */
  leading?: ReactNode
  title: ReactNode
  supporting?: ReactNode
  /** Trailing meta: a StatusChip, a Numeral, a short text. */
  trailing?: ReactNode
  /** Disclosure chevron (navigates). */
  chevron?: boolean
  /** Makes the whole row a button. */
  onSelect?: () => void
  selected?: boolean
  disabled?: boolean
}

/**
 * List row: min 64 (72 with supporting text); the full row is the target when `onSelect` is set. Rows sit
 * inside one `ListGroup` (one raised container, hairline dividers), never one card per row. A row is never
 * raised itself: it takes the `state-pressed` fill on press, with no shadow and no scale.
 */
export const ListItem = forwardRef<HTMLLIElement, ListItemProps>(function ListItem(
  { leadingIcon: Leading, leading, title, supporting, trailing, chevron = false, onSelect, selected = false, disabled = false, className, ...rest },
  ref,
) {
  const interactive = Boolean(onSelect) && !disabled
  const content = (
    <>
      {Leading || leading ? (
        <span className={cn('flex size-10 shrink-0 items-center justify-center', selected ? 'text-accent-text' : 'text-text-muted')}>
          {leading ?? (Leading ? <Leading aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} /> : null)}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 py-2">
        <span className={cn('block text-body-lg break-words', selected ? 'font-strong text-accent-text' : disabled ? 'text-disabled-fg' : 'text-text')}>{title}</span>
        {supporting ? <span className={cn('mt-0.5 block text-label font-body', disabled ? 'text-disabled-fg' : 'text-text-muted')}>{supporting}</span> : null}
      </span>
      {trailing ? <span className="flex shrink-0 items-center gap-2">{trailing}</span> : null}
      {selected ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-accent-text" /> : null}
      {/* On the pressed fill the chevron takes text-muted: text-faint misses 4.5:1 there (soft-surface.md §3a). */}
      {chevron ? <ChevronRight aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint group-active/row:text-text-muted" /> : null}
    </>
  )
  const rowClass = cn(
    'flex w-full items-center gap-3 px-4 text-left',
    supporting ? 'min-h-18' : 'min-h-16',
    selected && 'bg-selection night:ring-2 night:ring-inset night:ring-selection-edge',
  )
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect?.()
    }
  }
  return (
    <li ref={ref} className={cn('list-none', className)} {...rest}>
      {interactive ? (
        <div
          role="button"
          tabIndex={0}
          aria-current={selected ? 'true' : undefined}
          onClick={onSelect}
          onKeyDown={onKey}
          className={cn(rowClass, 'group/row cursor-pointer transition-colors duration-(--duration-1) ease-out', !selected && 'hover:bg-state-hover active:bg-state-pressed')}
        >
          {content}
        </div>
      ) : (
        <div className={rowClass} aria-disabled={disabled || undefined}>
          {content}
        </div>
      )}
    </li>
  )
})

export interface ListGroupProps extends HTMLAttributes<HTMLUListElement> {
  /**
   * surface: the one raised container for a list of records or a settings block (lit face + raised-1 + a
   * 1 dp hairline; do not put it inside a Card). plain: flat rows on the page background (a short list of
   * plain lines, or rows that already sit inside a Card).
   */
  variant?: 'surface' | 'plain'
  /** Divider inset: 56 when rows have a leading icon (default), 0 otherwise. */
  inset?: boolean
  /** Accessible name for the list. */
  label?: string
}

/** A list of ListItems with 1 dp dividers between rows: one shadow for the whole list, never one per row. */
export function ListGroup({ variant = 'surface', inset = true, label, className, children, ...rest }: ListGroupProps) {
  const items = Children.toArray(children).filter(isValidElement)
  return (
    <ul
      aria-label={label}
      className={cn(
        'm-0 flex list-none flex-col p-0',
        variant === 'surface' && 'overflow-hidden rounded-card border border-border bg-surface shadow-(--shadow-soft-raised-1)',
        className,
      )}
      {...rest}
    >
      {items.map((child, index) => (
        <Fragment key={child.key ?? index}>
          {index > 0 ? <li aria-hidden className={cn('h-px list-none bg-divider', inset ? 'ml-17' : 'ml-0')} /> : null}
          {child}
        </Fragment>
      ))}
    </ul>
  )
}
