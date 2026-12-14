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

/**
 * Section heading, flat on the panel: more space above (24) than below (8). No kicker or eyebrow labels.
 * Layout: the title and the action share the first row; the description runs under them at the full
 * width on phones (never squeezed beside the action), and under the title only from medium up, where the
 * action keeps its own column.
 */
export function SectionHeader({ title, description, action, as: Tag = 'h2', className, ...rest }: SectionHeaderProps) {
  return (
    <div className={cn('mt-6 mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 first:mt-0', className)} {...rest}>
      <Tag className="col-start-1 row-start-1 min-w-0 text-title font-strong text-balance text-text">{title}</Tag>
      {/* Title line 25, target 48: lifted 12 so the action centres on the title line; it borrows the 24 dp
          space above the heading, never the 8 below. From medium up it spans the description row too. */}
      {action ? <div className="col-start-2 row-start-1 -mt-3 flex shrink-0 items-center gap-2 medium:row-span-2">{action}</div> : null}
      {description ? (
        <p data-section-description="" className="col-span-2 row-start-2 mt-1 text-body text-text-muted medium:col-span-1">
          {description}
        </p>
      ) : null}
    </div>
  )
}
