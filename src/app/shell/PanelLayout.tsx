import { useEffect, useRef, type ReactNode } from 'react'

import { cn } from '@/design/cn'

import { focusDetailHeading, PANEL_WIDTH_CLASS, type PanelCapacity, type PanelId, usePanelCapacity, visiblePanels } from './panels'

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
  /**
   * Identity of what the detail panel shows (the selected record id). With `focusDetailOnChange`, a change
   * of this key while list and detail are side by side scrolls the detail to its top and moves focus to
   * its heading, so a keyboard (DeX) user lands in the record instead of tabbing through every row.
   */
  detailKey?: string | number | null
  /**
   * Focus the detail heading when `detailKey` changes (two or three panels only; never on first render).
   * The heading is the element marked `data-detail-heading`, else the first h1–h3 in the detail panel; it
   * gets tabIndex -1 if it has none. The shell then leaves focus there instead of on the app-bar title.
   */
  focusDetailOnChange?: boolean
  className?: string
}

/**
 * List / detail / tool panels. Each panel scrolls on its own and is separated by a 1 dp divider. The
 * list is clamp(320, 28vw, 440) wide (PANEL_WIDTH_CLASS); put a PageContainer inside each panel.
 * With room for one panel (compact, or medium under 800 dp) the chosen panel (or the stacked set)
 * flows in the page's own scroll, exactly like the phone: list first, detail behind Back.
 */
export function PanelLayout({ list, detail, tool, compactPanel, stackOnCompact, panels, detailKey, focusDetailOnChange = false, className }: PanelLayoutProps) {
  const current = usePanelCapacity()
  const capacity = panels ?? current
  const nodes: Record<PanelId, ReactNode> = { list, detail, tool }
  const given = { list: list != null, detail: detail != null, tool: tool != null }
  const detailRef = useRef<HTMLElement | null>(null)
  const lastKey = useRef(detailKey)
  useEffect(() => {
    if (lastKey.current === detailKey) return
    lastKey.current = detailKey
    if (!focusDetailOnChange || capacity === 1 || detailKey == null) return
    focusDetailHeading(detailRef.current)
  }, [detailKey, focusDetailOnChange, capacity])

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
          ref={id === 'detail' ? detailRef : undefined}
          data-panel={id}
          // overflow-x: clip — one over-wide child must not scroll the panel sideways.
          className={cn(
            'h-full min-h-0 overflow-x-clip overflow-y-auto overscroll-contain',
            ids.length === 1 ? 'min-w-0 flex-1' : PANEL_WIDTH_CLASS[id],
            index > 0 && 'border-l border-divider',
          )}
        >
          {nodes[id]}
        </section>
      ))}
    </div>
  )
}
