import { useMatches } from 'react-router'

/**
 * The route-handle contract (docs/integration-notes/shell.md). Put it on any route object:
 *   { path: '/ship', handle: { titleKey: 'ship:title' } satisfies RouteHandle, ... }
 * The deepest matching route that sets a field wins for that field.
 */
export interface RouteHandle {
  /** i18n key of the app-bar title, with its namespace: 'ship:title', 'shell:titles.home'. */
  titleKey?: string
  /**
   * Show the Back arrow in the app bar (sub-screens). Root tabs leave it off.
   * `'compact'`: only without the rail (a rail destination needs no Back where the rail shows it).
   * `'single-panel'`: only while one panel fits (compact, medium under 800 dp), where the screen is
   * the detail of a list that is no longer beside it.
   */
  showBack?: ShowBack
  /** Show the Quick add FAB on this screen (Phase 1: off everywhere). */
  fab?: boolean
  /** Hide the app bar (full-bleed screens that draw their own header). */
  hideTopBar?: boolean
}

export type ShowBack = boolean | 'compact' | 'single-panel'

const SHOW_BACK_MODES: readonly unknown[] = [true, false, 'compact', 'single-panel']

/** Resolves a handle's `showBack` for the current layout. */
export function resolveShowBack(showBack: ShowBack | undefined, layout: { compact: boolean; singlePanel: boolean }): boolean {
  if (showBack === 'compact') return layout.compact
  if (showBack === 'single-panel') return layout.singlePanel
  return showBack === true
}

export function mergeHandles(handles: readonly unknown[]): RouteHandle {
  const merged: RouteHandle = {}
  for (const handle of handles) {
    if (!handle || typeof handle !== 'object') continue
    const h = handle as RouteHandle
    if (typeof h.titleKey === 'string') merged.titleKey = h.titleKey
    if (SHOW_BACK_MODES.includes(h.showBack)) merged.showBack = h.showBack
    if (typeof h.fab === 'boolean') merged.fab = h.fab
    if (typeof h.hideTopBar === 'boolean') merged.hideTopBar = h.hideTopBar
  }
  return merged
}

/** The merged handle of the current route chain. */
export function useRouteHandle(): RouteHandle {
  const matches = useMatches()
  return mergeHandles(matches.map((match) => match.handle))
}
