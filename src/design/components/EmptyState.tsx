import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  icon: LucideIcon
  title: ReactNode
  /** One sentence naming what will appear here and why. */
  body: ReactNode
  /** One tonal button. */
  action?: ReactNode
}

/** Empty panel: icon 32 text-faint, title, one sentence, one action. Centred, no illustration. */
export function EmptyState({ icon: Icon, title, body, action, className, ...rest }: EmptyStateProps) {
  return (
    <div className={cn('mx-auto flex max-w-[44ch] flex-col items-center gap-2 px-4 py-10 text-center', className)} {...rest}>
      <Icon aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
      <h3 className="mt-2 text-title font-strong text-text">{title}</h3>
      <p className="text-body text-text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
