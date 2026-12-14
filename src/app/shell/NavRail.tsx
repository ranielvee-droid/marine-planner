import type { KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router'

import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { ThemeControl } from '@/design/components'
import { ICON_SIZES, ICON_STROKE, Settings, type LucideIcon } from '@/design/icons'

import { NAV_ITEMS, isNavItemActive } from './navItems'

function RailLink({ to, icon: Icon, label, active, end }: { to: string; icon: LucideIcon; label: string; active: boolean; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      data-rail-item
      aria-current={active ? 'page' : undefined}
      onClick={() => void haptics.selection()}
      className={cn('group flex h-18 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-button', active ? 'text-accent-text' : 'text-text-muted')}
    >
      <span
        className={cn(
          'flex h-8 w-14 items-center justify-center rounded-pill transition-colors duration-(--duration-2) ease-out',
          active
            ? 'bg-accent-muted shadow-(--shadow-soft-pressed) night:ring-2 night:ring-inset night:ring-selection-edge'
            : 'group-hover:bg-state-hover group-active:bg-state-pressed',
        )}
      >
        <Icon aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
      </span>
      {/* The rail is the flat panel (`bg`): text-muted 7.87 and accent-text 7.51 clear Day's 7:1 there.
          Selection is also carried by the pressed-in well, the accent icon and aria-current. */}
      <span className="max-w-full text-center text-caption font-strong">{label}</span>
    </NavLink>
  )
}

/** Arrow keys move between rail items (DESIGN.md: arrow keys in lists and the rail). */
function onRailKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-rail-item]'))
  const index = items.indexOf(document.activeElement as HTMLElement)
  if (index < 0) return
  event.preventDefault()
  const next = items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
  next?.focus()
}

export interface NavRailProps {
  /** Docked at the top (the quick-add FAB when the route enables it). */
  top?: ReactNode
}

/**
 * Navigation rail for medium and wider windows: 80 dp, flat on the panel (`bg`), a 1 dp `divider` on
 * the content edge; the selected item is a pressed-in well.
 * Items 72 tall (icon 28 + caption). Footer: the labelled vertical theme switcher (Day / Dark /
 * Night, one tap each) and Settings. On short
 * windows (phone landscape, < 600 tall) the footer would fall off screen, so the app bar carries
 * those two controls instead (AppShell) and the footer is hidden.
 */
export function NavRail({ top }: NavRailProps) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const settingsActive = pathname === '/settings' || pathname.startsWith('/settings/')
  return (
    <aside
      data-testid="nav-rail"
      onKeyDown={onRailKeyDown}
      className="flex h-full w-20 shrink-0 flex-col items-stretch border-r border-divider bg-bg pt-safe pb-safe pl-safe night:bg-bg-sunken"
    >
      {top ? <div className="flex justify-center pt-3">{top}</div> : null}
      <nav aria-label={t('shell:nav.label')} className="mt-3 min-h-0 flex-1 overflow-y-auto">
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {NAV_ITEMS.map((item) => (
            <li key={item.id}>
              <RailLink to={item.to} end={item.to === '/'} icon={item.icon} label={t(item.labelKey)} active={isNavItemActive(item, pathname)} />
            </li>
          ))}
        </ul>
      </nav>
      <div data-testid="rail-footer" className="flex flex-col items-center gap-2 pb-3 [@media(max-height:599px)]:hidden">
        <ThemeControl placement="rail" />
        <RailLink to="/settings" icon={Settings} label={t('shell:nav.settings')} active={settingsActive} />
      </div>
    </aside>
  )
}
