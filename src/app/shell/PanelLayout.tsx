import type { ReactNode } from 'react'

import { cn } from '@/design/cn'
import { type WindowClass, useWindowClass } from '@/lib/layout'

export type PanelId = 'list' | 'detail' | 'tool'

export interface PanelLayoutProps {
  list?: ReactNode
  detail?: ReactNode
  tool?: ReactNode
  /** Compact (one panel): which panel the route shows. Default: list, else the first given. */
  compactPanel?: PanelId
  /** Compact: render these panels stacked in one column instead of choosing one (landing screens). */
  stackOnCompact?: readonly PanelId[]
  /** Override the window class (tests, previews). */
  windowClass?: WindowClass
  className?: string
}

const ORDER: readonly PanelId[] = ['list', 'detail', 'tool']

/**
 * Which panels are on screen (DESIGN.md §8):
 * - compact: one (the route's choice);
 * - medium and expanded: list + detail (a tool opens as a side sheet, owned by the screen);
 * - large (>= 1200 = 80 + 360 + 360 + 400): list + detail + tool.
 * Panels that were not given are skipped.
 */
export function visiblePanels(windowClass: WindowClass, given: Readonly<Record<PanelId, boolean>>, compactPanel?: PanelId): PanelId[] {
  const available = ORDER.filter((id) => given[id])
  if (available.length === 0) return []
  if (windowClass === 'compact') {
    const choice = compactPanel && given[compactPanel] ? compactPanel : available[0]
    return choice ? [choice] : []
  }
  if (windowClass === 'large') return available
  const twoUp = available.filter((id) => id !== 'tool')
  return twoUp.length > 0 ? twoUp : available.slice(0, 1)
}

const PANEL_CLASS: Record<PanelId, string> = {
  list: 'w-90 max-w-1/2 shrink-0',
  detail: 'min-w-0 flex-1',
  tool: 'w-100 shrink-0',
}

/**
 * List / detail / tool panels. Each panel scrolls on its own and is separated by a 1 dp divider.
 * On compact the chosen panel (or the stacked set) flows in the page's own scroll.
 */
export function PanelLayout({ list, detail, tool, compactPanel, stackOnCompact, windowClass, className }: PanelLayoutProps) {
  const current = useWindowClass()
  const cls = windowClass ?? current
  const nodes: Record<PanelId, ReactNode> = { list, detail, tool }
  const given = { list: list != null, detail: detail != null, tool: tool != null }

  if (cls === 'compact') {
    const ids = stackOnCompact ? stackOnCompact.filter((id) => given[id]) : visiblePanels(cls, given, compactPanel)
    return (
      <div data-testid="panel-layout" data-panels={ids.length} className={cn('flex flex-col', className)}>
        {ids.map((id) => (
          <section key={id} data-panel={id} className="min-w-0">
            {nodes[id]}
          </section>
        ))}
      </div>
    )
  }

  const ids = visiblePanels(cls, given, compactPanel)
  return (
    <div data-testid="panel-layout" data-panels={ids.length} className={cn('flex h-full min-h-0', className)}>
      {ids.map((id, index) => (
        <section
          key={id}
          data-panel={id}
          className={cn('h-full min-h-0 overflow-y-auto overscroll-contain', ids.length === 1 ? 'min-w-0 flex-1' : PANEL_CLASS[id], index > 0 && 'border-l border-divider')}
        >
          {nodes[id]}
        </section>
      ))}
    </div>
  )
}
