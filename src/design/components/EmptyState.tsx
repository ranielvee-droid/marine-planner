import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../cn'
import type { LucideIcon } from '../icons'
import { IconTile } from './IconTile'

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  icon: LucideIcon
  title: ReactNode
  /** One sentence naming what will appear here and why. */
  body: ReactNode
  /** One tonal button. */
  action?: ReactNode
  /** Heading level of the title, to continue the page outline (h1 screen title -> h2 here). Default 2. */
  headingLevel?: 2 | 3 | 4
}

/** Empty panel: a pale icon tile, title, one sentence, one action. Left aligned, no illustration. */
export function EmptyState({ icon, title, body, action, headingLevel = 2, className, ...rest }: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const
  return (
    <div className={cn('flex max-w-[60ch] flex-col items-start gap-2 px-4 py-10 text-left', className)} {...rest}>
      <IconTile icon={icon} size="lg" />
      <Heading className="mt-2 text-title font-strong text-text">{title}</Heading>
      <p className="text-body text-text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
