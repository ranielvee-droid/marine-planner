import { ListGroup, ListItem, PageGrid, type PageGridColumns } from '@/design/components'
import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '@/design/icons'
import { useWindowClass } from '@/lib/layout'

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
  /** Most columns of the tablet grid (from 840 dp): 2, or 3 from 1200 dp. */
  columns?: PageGridColumns
  className?: string
  'data-testid'?: string
}

/**
 * What a tab will hold before its tools ship (Planner, Navigation): static entries, never a target.
 * Not focusable, no pressed state, no chevron, no per-row "Coming" chip (the page's one notice says
 * the tools arrive in app updates), bare icons in `text-muted`.
 *
 * Phone and medium: one list container (the kit's ListGroup: one raised surface, hairline dividers
 * inset past the icon), never a card per row. From 840 dp (expanded): the page grid of plain items on
 * the panel, a hairline above each, the glyph beside the title rather than on top of it, so the hub
 * uses the width without becoming a row of icon cards (craft rule D14).
 */
export function ToolPreviewList({ label, tools, columns = 3, className, 'data-testid': testId }: ToolPreviewListProps) {
  const windowClass = useWindowClass()
  const grid = windowClass === 'expanded' || windowClass === 'large'

  if (!grid) {
    return (
      <ListGroup label={label} data-testid={testId} data-tool-list="rows" className={className}>
        {tools.map((tool) => (
          <ListItem key={tool.id} data-tool-preview="" leadingIcon={tool.icon} title={tool.title} supporting={tool.description} />
        ))}
      </ListGroup>
    )
  }

  return (
    <PageGrid as="ul" columns={columns} aria-label={label} data-testid={testId} data-tool-list="grid" className={cn('m-0 list-none gap-y-0 p-0 medium:gap-y-0', className)}>
      {tools.map(({ id, icon: Icon, title, description }) => (
        <li key={id} data-tool-preview="" className="flex list-none items-start gap-3 border-t border-divider py-5">
          <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-text-muted" />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-body-lg font-strong text-text">{title}</span>
            <span className="max-w-[48ch] text-body text-text-muted">{description}</span>
          </span>
        </li>
      ))}
    </PageGrid>
  )
}
