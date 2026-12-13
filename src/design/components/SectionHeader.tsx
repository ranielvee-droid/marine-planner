import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../cn'

export interface SectionHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode
  description?: ReactNode
  /**
   * Top-right action: a tonal "Add …" Button, a ghost Button or an IconButton (48 dp). It sits on the
   * title line (centred on it), so a header with an action is barely taller than one without.
   */
  action?: ReactNode
  as?: 'h2' | 'h3'
}

/** Section heading: more space above (24) than below (8). No kicker labels. */
export function SectionHeader({ title, description, action, as: Tag = 'h2', className, ...rest }: SectionHeaderProps) {
  return (
    <div className={cn('mt-6 mb-2 flex items-start justify-between gap-3 first:mt-0', className)} {...rest}>
      <div className="min-w-0 flex-1">
        <Tag className="text-title font-strong text-balance text-text">{title}</Tag>
        {description ? <p className="mt-0.5 text-body text-text-muted">{description}</p> : null}
      </div>
      {/* Title line 28, target 48: lifted 10 so the action centres on the title line; it borrows the
          24 dp space above the heading, never the 8 below. */}
      {action ? <div className="-mt-2.5 flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  )
}
