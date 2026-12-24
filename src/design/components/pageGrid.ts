import { cn } from '../cn'

/** Most columns of the `wide` grid (and `PageGrid`): 2 or 3 from 840 dp; 3 needs 1400 dp (the full sidebar takes 244). */
export type PageGridColumns = 2 | 3

/**
 * The page grid: 16 gaps on phone, 24 from medium; cards size to their content (`items-start`,
 * min-content rows), so a short card never stretches to its neighbour's height.
 */
const GRID_BASE = 'grid grid-cols-1 content-start items-start gap-4 medium:gap-6 [grid-auto-rows:min-content]'
const GRID_COLUMNS: Record<PageGridColumns, string> = {
  2: 'expanded:grid-cols-2',
  3: 'expanded:grid-cols-2 min-[1400px]:grid-cols-3',
}

/** The class list of the page grid, for a grid inside a `dashboard` container or a panel. */
export function pageGridClass(columns: PageGridColumns = 2): string {
  return cn(GRID_BASE, GRID_COLUMNS[columns])
}
