import type { ReactNode } from 'react'

import { cn } from '@/design/cn'

import { type PanelCapacity, type PanelId, usePanelCapacity, visiblePanels } from './panels'

export type { PanelId }

export interface PanelLayoutProps {
  list?: ReactNode
  detail?: ReactNode
  tool?: ReactNode
  /** One panel (compact, and medium under 800 dp): which panel the route shows. Default: list, else the first given. */
  compactPanel?: PanelId
  /** One panel: render these panels stacked in one column instead of choosing one (landing screens). */
  stackOnCompact?: readonly PanelId[]
  /** Override the panel capacity (tests, previews). */
  panels?: PanelCapacity
  className?: string
}

const PANEL_CLASS: Record<PanelId, string> = {
  list: 'w-90 max-w-1/2 shrink-0',
  detail: 'min-w-0 flex-1',
  tool: 'w-100 shrink-0',
}

/**
 * List / detail / tool panels. Each panel scrolls on its own and is separated by a 1 dp divider.
 * With room for one panel (compact, or medium under 800 dp) the chosen panel (or the stacked set)
 * flows in the page's own scroll, exactly like the phone: list first, detail behind Back.
 */
export function PanelLayout({ list, detail, tool, compactPanel, stackOnCompact, panels, className }: PanelLayoutProps) {
  const current = usePanelCapacity()
  const capacity = panels ?? current
  const nodes: Record<PanelId, ReactNode> = { list, detail, tool }
  const given = { list: list != null, detail: detail != null, tool: tool != null }

  if (capacity === 1) {
    const ids = stackOnCompact ? stackOnCompact.filter((id) => given[id]) : visiblePanels(1, given, compactPanel)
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

  const ids = visiblePanels(capacity, given, compactPanel)
  return (
    <div data-testid="panel-layout" data-panels={ids.length} className={cn('flex h-full min-h-0', className)}>
      {ids.map((id, index) => (
        <section
          key={id}
          data-panel={id}
          // overflow-x: clip — one over-wide child must not scroll the panel sideways.
          className={cn(
            'h-full min-h-0 overflow-x-clip overflow-y-auto overscroll-contain',
            ids.length === 1 ? 'min-w-0 flex-1' : PANEL_CLASS[id],
            index > 0 && 'border-l border-divider',
          )}
        >
          {nodes[id]}
        </section>
      ))}
    </div>
  )
}
