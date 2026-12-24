import { Children, Fragment, forwardRef, isValidElement, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'

import { cn } from '../cn'
import { ChevronRight, ICON_SIZES, ICON_STROKE, Check, type LucideIcon } from '../icons'
import { IconTile } from './IconTile'
import type { TileTone } from './tileTone'

export interface ListItemProps extends Omit<HTMLAttributes<HTMLLIElement>, 'title'> {
  leadingIcon?: LucideIcon
  /** Colour of the leading icon's tile: `soft` (default) in ordinary lists, a gradient tone in menus. */
  iconTone?: TileTone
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
 * inside one `ListGroup`: one white block with hairlines for records, separate white rows for a menu.
 * Press takes the `state-pressed` fill, with no scale.
 */
export const ListItem = forwardRef<HTMLLIElement, ListItemProps>(function ListItem(
  { leadingIcon: Leading, iconTone = 'soft', leading, title, supporting, trailing, chevron = false, onSelect, selected = false, disabled = false, className, ...rest },
  ref,
) {
  const interactive = Boolean(onSelect) && !disabled
  const content = (
    <>
      {Leading || leading ? (
        <span className={cn('flex min-w-10 shrink-0 items-center justify-center', selected ? 'text-accent-text' : 'text-text-muted')}>
          {leading ??
            (Leading ? (
              <IconTile icon={Leading} tone={iconTone} size={iconTone === 'soft' ? 'sm' : 'md'} className={cn(selected && iconTone === 'soft' && 'bg-surface', disabled && 'bg-disabled-bg bg-none text-disabled-fg')} />
            ) : null)}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 py-2">
        <span className={cn('block text-body-lg font-strong break-words', selected ? 'text-accent-text' : disabled ? 'text-disabled-fg' : 'text-text')}>{title}</span>
        {supporting ? <span className={cn('mt-0.5 block text-label font-body', disabled ? 'text-disabled-fg' : 'text-text-muted')}>{supporting}</span> : null}
      </span>
      {trailing ? <span className="flex shrink-0 items-center gap-2">{trailing}</span> : null}
      {selected ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-accent-text" /> : null}
      {/* On the pressed fill the chevron takes text-muted: text-faint misses 4.5:1 there. */}
      {chevron ? <ChevronRight aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint group-active/row:text-text-muted" /> : null}
    </>
  )
  const rowClass = cn(
    'flex w-full items-center gap-3 px-4 text-left',
    supporting ? 'min-h-18' : 'min-h-16',
    selected && 'bg-selection',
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
   * surface: one white block for a list of records or a settings block (do not put it inside a Card).
   * rows: each row its own white rounded bar with space between, for a menu of destinations (a hub, the
   * Settings list), never for records. plain: flat rows (rows that already sit inside a Card).
   */
  variant?: 'surface' | 'rows' | 'plain'
  /** Divider inset: 56 when rows have a leading icon (default), 0 otherwise. */
  inset?: boolean
  /** Accessible name for the list. */
  label?: string
}

/** A list of ListItems: hairlines between rows, or (`rows`) a gap between separate white bars. */
export function ListGroup({ variant = 'surface', inset = true, label, className, children, ...rest }: ListGroupProps) {
  const items = Children.toArray(children).filter(isValidElement)
  return (
    <ul
      aria-label={label}
      className={cn(
        'm-0 flex list-none flex-col p-0',
        variant === 'surface' && 'overflow-hidden rounded-card bg-surface shadow-(--shadow-soft-raised-1)',
        variant === 'rows' && 'gap-2.5 [&>li]:overflow-hidden [&>li]:rounded-[24px] [&>li]:bg-surface [&>li]:shadow-(--shadow-soft-raised-1)',
        className,
      )}
      {...rest}
    >
      {items.map((child, index) => (
        <Fragment key={child.key ?? index}>
          {index > 0 && variant !== 'rows' ? <li aria-hidden className={cn('h-px list-none bg-divider', inset ? 'ml-17' : 'ml-0')} /> : null}
          {child}
        </Fragment>
      ))}
    </ul>
  )
}
