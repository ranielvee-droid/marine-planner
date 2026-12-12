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

const KIND: Record<NoticeKind, { icon: LucideIcon; className: string }> = {
  info: { icon: Info, className: 'bg-status-info-bg text-status-info-fg border-status-info-border' },
  success: { icon: CircleCheck, className: 'bg-status-ok-bg text-status-ok-fg border-status-ok-border' },
  warning: { icon: CircleAlert, className: 'bg-status-due-bg text-status-due-fg border-status-due-border' },
  error: { icon: TriangleAlert, className: 'bg-status-overdue-bg text-status-overdue-fg border-status-overdue-border' },
}

/** Inline message with icon + text and a full 1 dp frame (never a one-sided bar). Errors are role=alert. */
export function InlineNotice({ kind = 'info', title, children, action, className, ...rest }: InlineNoticeProps) {
  const { icon: Icon, className: tone } = KIND[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-card border px-4 py-3', tone, className)} {...rest}>
      <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title ? <p className="text-body font-strong">{title}</p> : null}
        {children ? <div className="text-body">{children}</div> : null}
        {action ? <div className="mt-2 -ml-3">{action}</div> : null}
      </div>
    </div>
  )
}
