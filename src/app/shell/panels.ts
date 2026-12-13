import { PANEL_FIT, type WindowClass, useMinWidth, useWindowClass } from '@/lib/layout'

export type PanelId = 'list' | 'detail' | 'tool'

/**
 * Panel widths (DESIGN.md §8, width rule). The list panel scales with the window, clamp(320, 28vw, 440):
 * 320 at the 800 dp two-panel threshold (80 rail + 320 list leaves a 400 dp detail), about 360 at 1280,
 * 440 from 1572 (the 12" landscape tablet), so two-line rows breathe on large screens and the list never
 * runs a whole tablet width while the detail starves. The detail takes the rest; the tool panel is 400.
 */
export const PANEL_WIDTH_CLASS: Readonly<Record<PanelId, string>> = {
  list: 'w-[clamp(320px,28vw,440px)] shrink-0',
  detail: 'min-w-0 flex-1',
  tool: 'w-100 shrink-0',
}

/** How many panels fit side by side. */
export type PanelCapacity = 1 | 2 | 3

const ORDER: readonly PanelId[] = ['list', 'detail', 'tool']

/**
 * Panel capacity (DESIGN.md §8 fit rule, never a list or detail under 360 dp):
 * - compact, and medium under 800 (80 + 360 + 360 does not fit): one panel;
 * - medium from 800, and expanded: list + detail (a tool opens as a side sheet, owned by the screen);
 * - large (>= 1200 = 80 + 360 + 360 + 400): list + detail + tool.
 */
export function panelCapacity(windowClass: WindowClass, twoFit: boolean): PanelCapacity {
  if (windowClass === 'compact') return 1
  if (windowClass === 'large') return 3
  if (windowClass === 'medium' && !twoFit) return 1
  return 2
}

/** The current panel capacity, from the window class and the 800 dp two-panel fit. */
export function usePanelCapacity(): PanelCapacity {
  const windowClass = useWindowClass()
  const twoFit = useMinWidth(PANEL_FIT.two)
  return panelCapacity(windowClass, twoFit)
}

/**
 * Which panels are on screen for a capacity. One panel: the route's choice (`preferred`), else the
 * first given. Two: list + detail. Three: all given. Panels that were not given are skipped.
 */
export function visiblePanels(capacity: PanelCapacity, given: Readonly<Record<PanelId, boolean>>, preferred?: PanelId): PanelId[] {
  const available = ORDER.filter((id) => given[id])
  if (available.length === 0) return []
  if (capacity === 1) {
    const choice = preferred && given[preferred] ? preferred : available[0]
    return choice ? [choice] : []
  }
  if (capacity === 3) return available
  const twoUp = available.filter((id) => id !== 'tool')
  return twoUp.length > 0 ? twoUp : available.slice(0, 1)
}

/**
 * Moves focus to the detail panel's heading (`[data-detail-heading]`, else the first h1–h3) without
 * scrolling the page, and scrolls the panel to its top. Exported for screens that build their own panes.
 */
export function focusDetailHeading(panel: HTMLElement | null): void {
  if (!panel) return
  const heading = panel.querySelector<HTMLElement>('[data-detail-heading]') ?? panel.querySelector<HTMLElement>('h1, h2, h3')
  panel.scrollTo?.({ top: 0 })
  if (!heading) return
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
  heading.focus({ preventScroll: true })
}
