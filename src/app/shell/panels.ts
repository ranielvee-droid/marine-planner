import type { WindowClass } from '@/lib/layout'

export type PanelId = 'list' | 'detail' | 'tool'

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
