import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../cn'
import { CircleAlert, CircleCheck, ICON_SIZES, ICON_STROKE, Info, TriangleAlert, type LucideIcon } from '../icons'

export type NoticeKind = 'info' | 'caution' | 'success' | 'warning' | 'error'

export interface InlineNoticeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /**
   * info: neutral fact. caution: undated advice ("check this before you sail"), neutral frame and a
   * CircleAlert in the text colour, never amber. warning: time-based "due" only (amber). success, error.
   */
  kind?: NoticeKind
  title?: ReactNode
  children?: ReactNode
  /**
   * Actions (ghost Buttons) placed after the text, left-aligned on the text's start line. A long label
   * wraps left-aligned inside its button, never onto centred lines (polish review #5).
   */
  action?: ReactNode
  /** Compact: 20 icon, label-size text, tighter padding (the cross-check disclaimer, side notes). */
  compact?: boolean
}

/**
 * `frame` paints the box; `icon` colours the glyph only. Titles and body sentences are always `text`
 * (the contrast floor is set by reading copy, not by the tint), so a notice title never reads as a
 * link or a status word. Info and caution are a quiet hairline frame on the surface they sit on: they
 * never become a lit block (Dark) or compete with the Night status tiers.
 */
const KIND: Record<NoticeKind, { glyph: LucideIcon; frame: string; icon: string }> = {
  info: { glyph: Info, frame: 'bg-transparent border-border-strong', icon: 'text-status-info-fg' },
  caution: { glyph: CircleAlert, frame: 'bg-transparent border-border-strong', icon: 'text-text' },
  success: { glyph: CircleCheck, frame: 'bg-status-ok-bg border-status-ok-border', icon: 'text-status-ok-fg' },
  warning: { glyph: CircleAlert, frame: 'bg-status-due-bg border-status-due-border', icon: 'text-status-due-fg' },
  error: { glyph: TriangleAlert, frame: 'bg-status-overdue-bg border-status-overdue-border', icon: 'text-status-overdue-fg' },
}

/**
 * Inline message with icon + text and a full 1 dp frame (never a one-sided bar). Errors are role=alert.
 * Flat (soft-surface.md §5b): a note sits on the panel, never raised, never a card.
 */
export function InlineNotice({ kind = 'info', title, children, action, compact = false, className, ...rest }: InlineNoticeProps) {
  const { glyph: Icon, frame, icon } = KIND[kind]
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      data-notice={kind}
      className={cn('flex items-start rounded-card border text-text', compact ? 'gap-2 px-3 py-2' : 'gap-3 px-4 py-3', frame, className)}
      {...rest}
    >
      <Icon aria-hidden size={compact ? ICON_SIZES.sm : ICON_SIZES.md} strokeWidth={ICON_STROKE} className={cn('shrink-0', !compact && 'mt-0.5', icon)} />
      <div className="min-w-0 flex-1">
        {title ? <p className={cn('font-strong text-text', compact ? 'text-label' : 'text-body')}>{title}</p> : null}
        {children ? <div className={cn('text-text', compact ? 'text-label' : 'text-body')}>{children}</div> : null}
        {action ? (
          <div data-notice-actions="" className="mt-2 -ml-3 flex flex-wrap items-center justify-start gap-x-2 gap-y-1 [&_button]:justify-start [&_button]:text-left">
            {action}
          </div>
        ) : null}
      </div>
    </div>
  )
}
