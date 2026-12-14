import { createContext, useContext, useLayoutEffect } from 'react'

import { usePanelCapacity } from './panels'

/**
 * A screen's own app-bar title (polish review #2). On a phone, a single-pane detail screen used to show two
 * large titles: the section in the app bar ("Documents") and the record in the content ("Passport"). With
 * `usePageTitle(record name)` the record name replaces the bar title while one panel fits, so it is the one
 * large title, and the screen drops its own heading (or uses `DetailTitle`, which does it for you).
 * With two or more panels the bar keeps the section name and the detail keeps its own heading.
 */

export interface PageTitleOverride {
  token: number
  title: string
}

export interface PageTitleApi {
  set: (title: string) => number
  clear: (token: number) => void
}

export const PageTitleContext = createContext<PageTitleApi | null>(null)

/** The current override, read by the shell. */
export const PageTitleValueContext = createContext<string | null>(null)

export interface UsePageTitleOptions {
  /**
   * `single-panel` (default): only while one panel fits (phones, medium under 800 dp), where the screen is
   * the detail of a list that is no longer beside it. `always`: on every layout (a full-page detail that is
   * never shown beside its list).
   */
  when?: 'single-panel' | 'always'
}

/**
 * Makes `title` (a record name: "Passport", "MV Pacific Star") the app-bar title of the current screen.
 * Returns `true` while the bar shows it: the screen then renders no second large title (the bar's h1 is
 * the screen's heading and receives focus on navigation). Returns `false` outside the shell, with no
 * title, or when two panels fit (the detail then keeps its own `data-detail-heading`).
 *
 *   const barOwnsTitle = usePageTitle(cert ? certificateTitle(cert) : null)
 *   {barOwnsTitle ? null : <h2 data-detail-heading className="text-headline …">{title}</h2>}
 */
export function usePageTitle(title: string | null | undefined, options: UsePageTitleOptions = {}): boolean {
  const { when = 'single-panel' } = options
  const api = useContext(PageTitleContext)
  const singlePanel = usePanelCapacity() === 1
  const active = Boolean(api && title && (when === 'always' || singlePanel))
  useLayoutEffect(() => {
    if (!active || !api || !title) return
    const token = api.set(title)
    return () => api.clear(token)
  }, [active, api, title])
  return active
}

/** The app-bar title override set by the current screen, if any (the shell reads it). */
export function usePageTitleOverride(): string | null {
  return useContext(PageTitleValueContext)
}
