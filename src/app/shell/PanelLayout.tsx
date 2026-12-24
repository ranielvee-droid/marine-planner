import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'

import { cn } from '@/design/cn'
import { DURATIONS_MS, EASINGS_CSS } from '@/design/motion'
import { getMotionTier } from '@/design/motionTier'

import { focusDetailHeading, LIST_OF_THREE_CLASS, PANEL_WIDTH_CLASS, type PanelCapacity, type PanelId, usePanelCapacity, visiblePanels } from './panels'

export type { PanelId }

/** Detail reveal stagger (craft rules A15): 30 ms between sections, at most 4 steps (0–90 ms). */
const REVEAL_STAGGER_MS = 30
const REVEAL_MAX_STEP = 3

/**
 * The detail panel's sections: down through single-child wrappers (the PageContainer and the like) to
 * the first element with several children, whose children are the sections. At most 4 levels deep.
 */
function detailSections(panel: HTMLElement): HTMLElement[] {
  let node: Element = panel
  for (let depth = 0; depth < 4; depth += 1) {
    const children = Array.from(node.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
    if (children.length !== 1) return children.filter((child) => typeof child.animate === 'function')
    node = children[0] as HTMLElement
  }
  return node instanceof HTMLElement && typeof node.animate === 'function' ? [node] : []
}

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

  // Rich tier (tablets): when the selection changes with list and detail side by side, the detail's
  // sections fade in and rise 8 px, staggered 30 ms apart and capped at 4 steps (craft rules A15),
  // 180 ms each, so the last settles by 270 ms. A state change, not navigation: never on first
  // render, never with one panel, interrupted by the next change. The row highlight itself is instant.
  const revealKey = useRef(detailKey)
  const reveal = useRef<Animation[]>([])
  useLayoutEffect(() => {
    if (revealKey.current === detailKey) return
    revealKey.current = detailKey
    if (capacity === 1 || detailKey == null || getMotionTier() !== 'rich') return
    const panel = detailRef.current
    if (!panel) return
    for (const running of reveal.current) running.cancel()
    reveal.current = detailSections(panel).map((section, index) =>
      section.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], {
        duration: DURATIONS_MS.base,
        delay: Math.min(index, REVEAL_MAX_STEP) * REVEAL_STAGGER_MS,
        easing: EASINGS_CSS.out,
        fill: 'backwards',
      }),
    )
  }, [detailKey, capacity])
  useEffect(
    () => () => {
      for (const running of reveal.current) running.cancel()
    },
    [],
  )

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
            ids.length === 1 ? 'min-w-0 flex-1' : ids.length === 3 && id === 'list' ? LIST_OF_THREE_CLASS : PANEL_WIDTH_CLASS[id],
            index > 0 && 'border-l border-divider',
          )}
        >
          {nodes[id]}
        </section>
      ))}
    </div>
  )
}
