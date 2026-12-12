import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router'

import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE } from '@/design/icons'

import { NAV_ITEMS, isNavItemActive } from './navItems'

/**
 * Phone bottom navigation: 80 dp including the bottom inset (64 content), five destinations,
 * labels always visible. Selected: 56 x 32 accent-muted pill behind the icon, accent-text icon + label.
 */
export function BottomNav() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  return (
    <nav aria-label={t('shell:nav.label')} data-testid="bottom-nav" className="z-30 shrink-0 border-t border-border bg-surface pb-safe px-safe">
      <ul className="m-0 flex h-16 list-none items-stretch p-0">
        {NAV_ITEMS.map((item) => {
          const active = isNavItemActive(item, pathname)
          const Icon = item.icon
          return (
            <li key={item.id} className="flex min-w-16 flex-1">
              <NavLink
                to={item.to}
                end={item.to === '/'}
                aria-current={active ? 'page' : undefined}
                onClick={() => void haptics.selection()}
                className={cn(
                  'group flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-button',
                  active ? 'text-accent-text' : 'text-text-muted',
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-14 items-center justify-center rounded-pill transition-colors duration-(--duration-2) ease-out',
                    active ? 'bg-accent-muted night:ring-2 night:ring-inset night:ring-selection-edge' : 'group-hover:bg-state-hover group-active:bg-state-pressed',
                  )}
                >
                  <Icon aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
                </span>
                <span className="text-caption font-strong">{t(item.labelKey)}</span>
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
