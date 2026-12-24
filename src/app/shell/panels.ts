import { PANEL_FIT, type WindowClass, useMinWidth, useWindowClass } from '@/lib/layout'

export type PanelId = 'list' | 'detail' | 'tool'

/**
 * Panel widths with two panels: the list scales with the window, clamp(320, 28vw, 440), so two-line rows
 * breathe on large screens; the detail takes the rest. With three (from 1280 dp) the list and the tool give
 * up a little so the detail keeps at least 380.
 */
export const PANEL_WIDTH_CLASS: Readonly<Record<PanelId, string>> = {
  list: 'w-[clamp(320px,28vw,440px)] shrink-0',
  detail: 'min-w-0 flex-1',
  tool: 'w-[clamp(340px,27vw,420px)] shrink-0',
}

/** The list beside both other panels. */
export const LIST_OF_THREE_CLASS = 'w-[clamp(300px,24vw,400px)] shrink-0'

/** How many panels fit side by side. */
export type PanelCapacity = 1 | 2 | 3

const ORDER: readonly PanelId[] = ['list', 'detail', 'tool']

/**
 * Panel capacity (never a list under 300 dp or a detail under 370):
 * - compact, and medium under 800: one panel;
 * - from 800: list + detail (a tool opens as a side sheet, owned by the screen);
 * - from 1280: list + detail + tool.
 */
export function panelCapacity(windowClass: WindowClass, twoFit: boolean, threeFit: boolean): PanelCapacity {
  if (windowClass === 'compact') return 1
  if (threeFit) return 3
  if (windowClass === 'medium' && !twoFit) return 1
  return 2
}

/** The current panel capacity, from the window class and the two fit widths. */
export function usePanelCapacity(): PanelCapacity {
  const windowClass = useWindowClass()
  const twoFit = useMinWidth(PANEL_FIT.two)
  const threeFit = useMinWidth(PANEL_FIT.three)
  return panelCapacity(windowClass, twoFit, threeFit)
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
