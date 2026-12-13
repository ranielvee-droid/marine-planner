import type { CSSProperties } from 'react'

import type { WindowClass } from '@/lib/layout'

/** "Expiring soon" means within this many months (owner's plan). */
export const EXPIRING_WINDOW_MONTHS = 3

export type DashboardLayout = 'stack' | 'grid2' | 'grid3'

/** Smallest content height at which the tablet grid is sized to the window instead of scrolling. */
export const FIT_MIN_HEIGHT = 600

/**
 * Phone: one column in the owner's order. Tablet: a grid; three columns on wide landscape windows.
 * `fit` = the grid is sized to the visible height so nothing scrolls (tablets); short windows
 * (phone landscape) keep a scrolling grid.
 */
export function chooseLayout(windowClass: WindowClass, width: number, height: number): { layout: DashboardLayout; fit: boolean } {
  if (windowClass === 'compact' || width < 560) return { layout: 'stack', fit: false }
  const layout: DashboardLayout = width >= 1100 && width > height * 1.15 ? 'grid3' : 'grid2'
  return { layout, fit: height >= FIT_MIN_HEIGHT }
}

export const GRID_STYLE: Record<Exclude<DashboardLayout, 'stack'>, { fit: CSSProperties; flow: CSSProperties }> = {
  grid2: {
    fit: {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gridTemplateAreas: '"today today" "overdue expiring" "contract backup" "rest quick"',
      // Rows take their content height and shrink (each card then scrolls inside) only when the
      // window is too short; spare height stays below the grid instead of stretching the cards.
      gridTemplateRows: 'repeat(4, minmax(0, auto))',
      alignContent: 'start',
    },
    flow: {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gridTemplateAreas: '"today today" "overdue expiring" "contract backup" "rest quick"',
    },
  },
  grid3: {
    fit: {
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gridTemplateAreas: '"today today contract" "overdue expiring backup" "rest quick quick"',
      gridTemplateRows: 'minmax(0, 1.15fr) minmax(0, 1fr) auto',
    },
    flow: {
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gridTemplateAreas: '"today today contract" "overdue expiring backup" "rest quick quick"',
    },
  },
}

