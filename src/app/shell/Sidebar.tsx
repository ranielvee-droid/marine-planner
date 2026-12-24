import type { KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router'

import { AppMark } from '@/app/AppMark'
import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, Settings, type LucideIcon } from '@/design/icons'

import { SIDEBAR_ITEMS, isNavItemActive } from './navItems'

interface SidebarLinkProps {
  to: string
  icon: LucideIcon
  label: string
  active: boolean
  end?: boolean
  /** Icon above a caption (narrow sidebar) instead of icon and label in one pill. */
  narrow: boolean
}

function SidebarLink({ to, icon: Icon, label, active, end, narrow }: SidebarLinkProps) {
  const common = { to, end, 'data-sidebar-item': true, 'aria-current': active ? ('page' as const) : undefined, onClick: () => void haptics.selection() }
  if (narrow) {
    return (
      <NavLink {...common} className={cn('group flex min-h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-key [@media(max-height:449px)]:min-h-13', active ? 'text-accent-text' : 'text-text-muted')}>
        <span
          className={cn(
            'flex h-9 w-14 items-center justify-center rounded-pill transition-colors duration-(--duration-2) ease-out [@media(max-height:449px)]:h-8',
            active ? 'surface-accent' : 'group-hover:bg-state-hover group-active:bg-state-pressed',
          )}
        >
          <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
        </span>
        <span className="max-w-full text-center text-caption font-strong">{label}</span>
      </NavLink>
    )
  }
  return (
    <NavLink
      {...common}
      className={cn(
        'flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-[26px] px-4 text-body font-strong transition-colors duration-(--duration-1) ease-out',
        active ? 'surface-accent shadow-(--shadow-accent)' : 'text-text-muted hover:bg-state-hover active:bg-state-pressed',
      )}
    >
      <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className="min-w-0">{label}</span>
    </NavLink>
  )
}

/** Arrow keys move between the sidebar's items (DESIGN.md: arrow keys in lists and the sidebar). */
function onItemsKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-sidebar-item]'))
  const index = items.indexOf(document.activeElement as HTMLElement)
  if (index < 0) return
  event.preventDefault()
  const next = items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
  next?.focus()
}

export interface SidebarProps {
  /** Narrow (88 dp with its margin): icons over captions, for tablets under 960 dp and short windows. */
  narrow?: boolean
  /** Docked under the app mark (the quick-add button when the route enables it). */
  top?: ReactNode
}

/**
 * The tablet sidebar: a white rounded panel floating 12 dp inside the window edge. Full (232 dp): the app
 * mark and name, the five destinations and exam study as pills with the current one in blue, Settings at the foot.
 * Narrow (76 dp): the same items as icons over captions. On short windows (under 600 tall) Settings would
 * fall off the panel, so it moves to the app bar (AppShell), the foot is hidden. Under 450 tall
 * (a phone held sideways) the items are 52 dp high and spread over the panel, so all six show.
 */
export function Sidebar({ narrow = false, top }: SidebarProps) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const settingsActive = pathname === '/settings' || pathname.startsWith('/settings/')
  return (
    <aside data-testid="sidebar" data-narrow={narrow || undefined} onKeyDown={onItemsKeyDown} className="h-full shrink-0 pt-safe pb-safe pl-safe">
      <div className="h-full py-3 pl-3">
        <div className={cn('flex h-full flex-col rounded-card bg-surface shadow-(--shadow-soft-raised-1)', narrow ? 'w-19 px-1 py-3' : 'w-58 px-3 py-4')}>
          <div className={cn('flex items-center gap-3', narrow ? 'justify-center [@media(max-height:599px)]:hidden' : 'px-2')}>
            <AppMark size={narrow ? 40 : 44} />
            {narrow ? null : <span className="min-w-0 font-(family-name:--font-display) text-body-lg leading-5 font-figure-display text-text">{t('app.name')}</span>}
          </div>
          {top ? <div className="flex justify-center pt-3">{top}</div> : null}
          <nav aria-label={t('shell:nav.label')} className={cn('min-h-0 flex-1 overflow-y-auto', narrow ? 'mt-4 [@media(max-height:599px)]:mt-0' : '-mx-3 mt-6 px-3')}>
            <ul className={cn('m-0 flex list-none flex-col p-0', narrow ? 'gap-1 [@media(max-height:449px)]:min-h-full [@media(max-height:449px)]:justify-between [@media(max-height:449px)]:gap-0' : 'gap-1.5')}>
              {SIDEBAR_ITEMS.map((item) => (
                <li key={item.id}>
                  <SidebarLink to={item.to} end={item.to === '/'} icon={item.icon} label={t(item.labelKey)} active={isNavItemActive(item, pathname)} narrow={narrow} />
                </li>
              ))}
            </ul>
          </nav>
          <div data-testid="sidebar-footer" className="pt-2 [@media(max-height:599px)]:hidden">
            <SidebarLink to="/settings" icon={Settings} label={t('shell:nav.settings')} active={settingsActive} narrow={narrow} />
          </div>
        </div>
      </div>
    </aside>
  )
}
