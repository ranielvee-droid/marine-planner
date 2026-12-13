import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../cn'
import { CircleAlert, CircleCheck, ICON_SIZES, ICON_STROKE, Info, TriangleAlert, type LucideIcon } from '../icons'

export type NoticeKind = 'info' | 'success' | 'warning' | 'error'

export interface InlineNoticeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  kind?: NoticeKind
  title?: ReactNode
  children?: ReactNode
  /** An action (ghost Button) placed after the text. */
  action?: ReactNode
}

/**
 * `frame` paints the box; `accent` colours the icon and title only. Body sentences are always `text`
 * (the contrast floor is set by reading copy, not by the tint). Info is a quiet hairline frame on the
 * surface it sits on: it never becomes a lit block (Dark) or competes with the Night status tiers.
 */
const KIND: Record<NoticeKind, { icon: LucideIcon; frame: string; accent: string }> = {
  info: { icon: Info, frame: 'bg-transparent border-border-strong', accent: 'text-status-info-fg' },
  success: { icon: CircleCheck, frame: 'bg-status-ok-bg border-status-ok-border', accent: 'text-status-ok-fg' },
  warning: { icon: CircleAlert, frame: 'bg-status-due-bg border-status-due-border', accent: 'text-status-due-fg' },
  error: { icon: TriangleAlert, frame: 'bg-status-overdue-bg border-status-overdue-border', accent: 'text-status-overdue-fg' },
}

/** Inline message with icon + text and a full 1 dp frame (never a one-sided bar). Errors are role=alert. */
export function InlineNotice({ kind = 'info', title, children, action, className, ...rest }: InlineNoticeProps) {
  const { icon: Icon, frame, accent } = KIND[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-card border px-4 py-3 text-text', frame, className)} {...rest}>
      <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className={cn('mt-0.5 shrink-0', accent)} />
      <div className="min-w-0 flex-1">
        {title ? <p className={cn('text-body font-strong', accent)}>{title}</p> : null}
        {children ? <div className="text-body text-text">{children}</div> : null}
        {action ? <div className="mt-2 -ml-3">{action}</div> : null}
      </div>
    </div>
  )
}
