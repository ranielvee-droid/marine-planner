import { forwardRef, useContext, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'

import { cn } from '../cn'
import { ChevronRight, ICON_SIZES, ICON_STROKE } from '../icons'
import { CardContext, CardInteractiveContext } from './cardContext'
import { transition } from './styles'

export type CardElevation = 0 | 1 | 2

export type CardVariant = 'raised' | 'flat'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Soft surface (docs/design/soft-surface.md §5): `raised` (default) is the lit face + raised-1 shadow + a 1 dp
   * hairline, for content that earns a surface: a group of related, actionable things (a settings block, a
   * Readout with its working, a dashboard tile that opens something). `flat` is content on the panel: no
   * fill, no shadow, a hairline frame at most (a page intro, a short summary, a single note). When unsure,
   * use `flat` or no Card at all. A list of records is one `ListGroup`, never a card per row.
   */
  variant?: CardVariant
  /** Legacy depth: 0 = `flat`, 1 = raised-1 (default), 2 = raised-2 (a lifted item). Prefer `variant`. */
  elevation?: CardElevation
  /**
   * The whole card is one target (the open grammar: no footer link repeating the title): role=button,
   * Enter/Space activate, visible focus ring, `state-pressed` on press, and a trailing ChevronRight 24 in
   * `text-faint`. With a CardHeader the chevron sits at the end of the header row; without one it sits
   * top-right. Do not put other buttons inside an interactive card.
   */
  interactive?: boolean
  /** Selected (tablet list-detail). */
  selected?: boolean
  /** Padding: 16 on phone, 20 from medium (default), or none for edge-to-edge lists. */
  padding?: 'default' | 'none'
  /** Semantic element; `section` or `article` when the card is a landmark of content. */
  as?: 'div' | 'section' | 'article' | 'li'
}

// The hairline stays on raised cards too: it keeps the card visible when glare washes the shadow out.
const ELEVATION: Record<CardElevation, string> = {
  0: 'border border-border',
  1: 'border border-border shadow-(--shadow-soft-raised-1)',
  2: 'border border-border shadow-(--shadow-soft-raised-2)',
}

// Flat content sits on the panel (no lit face); Night keeps its surface step.
const FILL: Record<CardElevation, string> = { 0: 'bg-transparent night:bg-surface', 1: 'bg-surface', 2: 'bg-surface-raised' }

/**
 * Interactive card (the open grammar): DeX hover deepens the shadow (raised-2) and nudges the chevron
 * (motion.css); press cuts raised -> inset (`surface-inset` + pressed shadow, no transition on the shadow)
 * and scales to 0.97 on tablets; the chevron takes `text-muted` on the pressed fill (`text-faint` misses
 * 4.5:1 there). Night: the `state-pressed` fill and a `border-strong` hover edge, no shadow.
 */
const INTERACTIVE =
  'hover:shadow-(--shadow-soft-raised-2) active:bg-surface-inset active:shadow-(--shadow-soft-pressed) night:hover:border-border-strong night:hover:bg-state-hover night:active:bg-state-pressed'

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { variant, elevation: elevationProp, interactive = false, selected = false, padding = 'default', as = 'div', className, children, onClick, onKeyDown, ...rest },
  ref,
) {
  const elevation: CardElevation = variant === 'flat' ? 0 : variant === 'raised' ? (elevationProp && elevationProp > 0 ? elevationProp : 1) : (elevationProp ?? 1)
  // Rendered as the chosen element; typed as div for the handler signatures.
  const Tag = as as 'div'
  const nested = useContext(CardContext)
  if (nested && import.meta.env.DEV) {
    console.error('Card: cards are never nested. Use a ListGroup, KeyValue or a plain section inside the card instead.')
  }
  const handleKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    onKeyDown?.(event)
    if (!interactive || event.defaultPrevented) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      event.currentTarget.click()
    }
  }
  return (
    <CardContext.Provider value={true}>
      <CardInteractiveContext.Provider value={interactive}>
        <Tag
          ref={ref}
          role={interactive ? 'button' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-pressed={interactive && selected ? true : undefined}
          onClick={onClick}
          onKeyDown={handleKey}
          data-selected={selected || undefined}
          data-interactive={interactive || undefined}
          data-surface={elevation === 0 ? 'flat' : 'raised'}
          className={cn(
            'relative rounded-card text-text',
            ELEVATION[elevation],
            padding === 'default' && 'p-4 medium:p-5',
            selected ? 'bg-selection night:ring-2 night:ring-inset night:ring-selection-edge' : FILL[elevation],
            interactive && cn('group/card flex cursor-pointer items-start gap-3 text-left', transition, !selected && INTERACTIVE),
            className,
          )}
          {...rest}
        >
          {interactive ? (
            <>
              <div className="min-w-0 flex-1">{children}</div>
              {/* Fallback when the card has no CardHeader (which then carries the chevron itself). */}
              <ChevronRight
                aria-hidden
                data-card-chevron="fallback"
                size={ICON_SIZES.md}
                strokeWidth={ICON_STROKE}
                className="mt-0.5 shrink-0 text-text-faint group-active/card:text-text-muted group-has-[[data-card-chevron=header]]/card:hidden"
              />
            </>
          ) : (
            children
          )}
        </Tag>
      </CardInteractiveContext.Provider>
    </CardContext.Provider>
  )
})

export interface CardHeaderProps extends HTMLAttributes<HTMLDivElement> {
  /** Trailing slot: a status chip, an icon button or a figure. */
  trailing?: ReactNode
}

/** Header row: title block, then the trailing slot (and, in an interactive Card, the ChevronRight 24). */
export function CardHeader({ trailing, className, children, ...rest }: CardHeaderProps) {
  const interactive = useContext(CardInteractiveContext)
  return (
    <div className={cn('flex min-h-8 flex-wrap items-start justify-between gap-x-3 gap-y-2', className)} {...rest}>
      <div className="min-w-0 flex-1">{children}</div>
      {trailing || interactive ? (
        <div className="flex shrink-0 items-center gap-2">
          {trailing}
          {interactive ? <ChevronRight aria-hidden data-card-chevron="header" size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint group-active/card:text-text-muted" /> : null}
        </div>
      ) : null}
    </div>
  )
}

export interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: 'h2' | 'h3' | 'h4'
}

export function CardTitle({ as: Tag = 'h3', className, ...rest }: CardTitleProps) {
  return <Tag className={cn('text-title font-strong text-text in-data-selected:text-accent-text', className)} {...rest} />
}

export function CardDescription({ className, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mt-1 text-body text-text-muted', className)} {...rest} />
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-3 text-body text-text', className)} {...rest} />
}

/** Actions at the foot of a card: the primary goes last (right); a delete never sits beside it (C5). */
export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-4 flex flex-wrap items-center justify-end gap-2', className)} {...rest} />
}
