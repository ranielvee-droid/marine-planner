import type { CSSProperties } from 'react'

import type { WindowClass } from '@/lib/layout'

/** "Expiring soon" means within this many months (owner's plan). */
export const EXPIRING_WINDOW_MONTHS = 3

export type DashboardLayout = 'stack' | 'grid2' | 'grid3'

/** Grid areas, in the order Home reads: what has data first, later-phase features last. */
export type DashboardArea = 'today' | 'contract' | 'overdue' | 'expiring' | 'backup' | 'later'

/**
 * Phone: one column in the owner's order. Tablet: a grid of cards that size to their content
 * (DESIGN.md width rule): rows are min-content and packed at the top, never stretched to the window
 * height, so no card is mostly empty and no action is pinned in a far corner. A shorter page beats
 * empty card interiors. Three columns on wide landscape windows.
 */
export function chooseLayout(windowClass: WindowClass, width: number, height: number): { layout: DashboardLayout } {
  if (windowClass === 'compact' || width < 560) return { layout: 'stack' }
  return { layout: width >= 1100 && width > height * 1.15 ? 'grid3' : 'grid2' }
}

const ROWS: CSSProperties = {
  gridAutoRows: 'min-content',
  alignContent: 'start',
  alignItems: 'start',
}

export const GRID_STYLE: Record<Exclude<DashboardLayout, 'stack'>, CSSProperties> = {
  grid2: {
    ...ROWS,
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gridTemplateAreas: '"today today" "contract contract" "overdue expiring" "backup later"',
  },
  grid3: {
    ...ROWS,
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gridTemplateAreas: '"today today contract" "overdue expiring backup" "later later later"',
  },
}

/** Stable style objects per area, so memoised cards do not re-render for a new `style` prop. */
export const AREA_STYLE: Record<DashboardArea, CSSProperties> = {
  today: { gridArea: 'today' },
  contract: { gridArea: 'contract' },
  overdue: { gridArea: 'overdue' },
  expiring: { gridArea: 'expiring' },
  backup: { gridArea: 'backup' },
  later: { gridArea: 'later' },
}

/** Rows a status tile lists before "N more": 3 on phone, 5 on tablet. */
export function tileRows(layout: DashboardLayout): number {
  return layout === 'stack' ? 3 : 5
}
