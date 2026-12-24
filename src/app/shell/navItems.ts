import { CalendarDays, Compass, GraduationCap, House, Ship, UserRound, type LucideIcon } from '@/design/icons'

export interface NavItem {
  id: 'home' | 'planner' | 'navigation' | 'ship' | 'me' | 'study'
  to: string
  icon: LucideIcon
  /** common namespace: nav.* */
  labelKey: string
}

/** The five destinations, fixed order and glyphs (DESIGN.md §6d). */
export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'home', to: '/', icon: House, labelKey: 'nav.home' },
  { id: 'planner', to: '/planner', icon: CalendarDays, labelKey: 'nav.planner' },
  { id: 'navigation', to: '/navigation', icon: Compass, labelKey: 'nav.navigation' },
  { id: 'ship', to: '/ship', icon: Ship, labelKey: 'nav.ship' },
  { id: 'me', to: '/me', icon: UserRound, labelKey: 'nav.me' },
]

/** The sidebar has room for one more place; on a phone it opens from Home and the bar keeps its five. */
export const SIDEBAR_ITEMS: readonly NavItem[] = [...NAV_ITEMS, { id: 'study', to: '/study', icon: GraduationCap, labelKey: 'nav.study' }]

/** Root destinations: Back leaves the app from here instead of trapping the user. */
export const ROOT_PATHS: readonly string[] = [...NAV_ITEMS.map((item) => item.to), '/onboarding']

export function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.replace(/\/+$/, '') || '/'
  return pathname || '/'
}

/** Home is active on `/` only; the other tabs also on their sub-paths. */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
  const path = normalizePath(pathname)
  if (item.to === '/') return path === '/'
  return path === item.to || path.startsWith(`${item.to}/`)
}

export function isRootPath(pathname: string): boolean {
  return ROOT_PATHS.includes(normalizePath(pathname))
}
