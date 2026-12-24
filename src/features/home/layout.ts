import type { WindowClass } from '@/lib/layout'

/** "Expiring soon" means within this many months (owner's plan). */
export const EXPIRING_WINDOW_MONTHS = 3

/** `stack`: one column. `split`: two columns that each keep their own height. */
export type DashboardLayout = 'stack' | 'split'

/**
 * One column on phones and portrait tablets, in reading order: the contract, the three figures, today,
 * what needs action, the backup. Two columns from 880 dp of content: contract and today on the left, the
 * figures, the action list and the backup on the right. Cards size to their content and never stretch.
 */
export function chooseLayout(windowClass: WindowClass, width: number): DashboardLayout {
  return windowClass === 'compact' || width < 880 ? 'stack' : 'split'
}

/** Rows the action list shows before "N more": 4 on phone, 6 on tablet. */
export function attentionRows(windowClass: WindowClass): number {
  return windowClass === 'compact' ? 4 : 6
}
