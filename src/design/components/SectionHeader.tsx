import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../cn'

export interface SectionHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode
  description?: ReactNode
  /** Trailing action (a ghost Button or IconButton). */
  action?: ReactNode
  as?: 'h2' | 'h3'
}

/** Section heading: more space above (24) than below (8). No kicker labels. */
export function SectionHeader({ title, description, action, as: Tag = 'h2', className, ...rest }: SectionHeaderProps) {
  return (
    <div className={cn('mt-6 mb-2 flex items-end justify-between gap-3 first:mt-0', className)} {...rest}>
      <div className="min-w-0 flex-1">
        <Tag className="text-title font-strong text-text">{title}</Tag>
        {description ? <p className="mt-0.5 text-body text-text-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
