import type { ReactNode } from 'react'

import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '@/design/icons'

export interface ToolPreview {
  id: string
  icon: LucideIcon
  title: string
  description: string
}

export interface ToolPreviewListProps {
  /** Accessible name of the list (the section heading). */
  label: string
  tools: readonly ToolPreview[]
  className?: string
  'data-testid'?: string
}

/**
 * What a tab will hold before its tools ship (Planner, Navigation): static entries, never a target.
 * Not focusable, no pressed state, no chevron, no per-row "Coming" chip (the page's one notice says
 * the tools arrive in app updates), bare icons in `text-muted`.
 *
 * Phone and medium: one surface list with 1 dp dividers inset past the icon, like a ListGroup.
 * From 840 dp (expanded): a two-column grid of flat hairline cards (elevation 0, so none reads as a
 * raised, tappable card), each with its short description.
 */
export function ToolPreviewList({ label, tools, className, 'data-testid': testId }: ToolPreviewListProps) {
  return (
    <ul
      aria-label={label}
      data-testid={testId}
      className={cn(
        'm-0 flex list-none flex-col overflow-hidden rounded-card border border-border bg-surface p-0 shadow-(--shadow-1)',
        'expanded:grid expanded:grid-cols-2 expanded:gap-4 expanded:overflow-visible expanded:rounded-none expanded:border-0 expanded:bg-transparent expanded:shadow-none',
        className,
      )}
    >
      {tools.map((tool) => (
        <ToolPreviewItem key={tool.id} icon={tool.icon} title={tool.title}>
          {tool.description}
        </ToolPreviewItem>
      ))}
    </ul>
  )
}

function ToolPreviewItem({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <li
      data-tool-preview=""
      className={cn(
        'group/tool flex list-none items-center gap-3 pl-4 expanded:items-start expanded:gap-4',
        'expanded:rounded-card expanded:border expanded:border-border expanded:bg-surface expanded:p-5',
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center text-text-muted expanded:size-6 expanded:pt-0.5">
        <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
      </span>
      {/* The divider sits on the text block, so it starts past the icon (inset 56) and skips the first row. */}
      <span className="flex min-h-18 min-w-0 flex-1 flex-col justify-center border-t border-divider py-3 pr-4 group-first/tool:border-t-0 expanded:min-h-0 expanded:border-t-0 expanded:p-0">
        <span className="block text-body-lg text-text expanded:font-strong">{title}</span>
        <span className="mt-0.5 block text-label text-text-muted expanded:mt-1 expanded:text-body">{children}</span>
      </span>
    </li>
  )
}
