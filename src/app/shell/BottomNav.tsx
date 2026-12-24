import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router'

import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { Dome } from '@/design/components'
import { ICON_SIZES, ICON_STROKE } from '@/design/icons'

import { NAV_ITEMS, isNavItemActive, type NavItem } from './navItems'

/**
 * Phone bottom bar (root tabs): a white bar with round top corners and five destinations, labels always
 * visible. The middle one, Navigation, is a raised round blue button on a dome in the bar's edge.
 * The bar is 68 dp plus the bottom inset; the button rises 26 dp above it.
 * Selected: a pale blue pill behind the icon, blue icon and label, and aria-current; the centre button,
 * always blue, shows it with a ring and the blue label.
 */
export function BottomNav() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  return (
    <nav aria-label={t('shell:nav.label')} data-testid="bottom-nav" className="relative z-30 shrink-0 [filter:drop-shadow(var(--shadow-bar))]">
      <Dome />
      <div className="rounded-t-card bg-surface pb-safe px-safe">
        <ul className="m-0 flex h-17 list-none items-stretch p-0 px-1.5">
          {NAV_ITEMS.map((item) => (
            <li key={item.id} className="flex min-w-0 flex-1">
              {item.id === 'navigation' ? <CentreItem item={item} active={isNavItemActive(item, pathname)} /> : <BarItem item={item} active={isNavItemActive(item, pathname)} />}
            </li>
          ))}
        </ul>
      </div>
    </nav>
  )
}

function BarItem({ item, active }: { item: NavItem; active: boolean }) {
  const { t } = useTranslation()
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      aria-current={active ? 'page' : undefined}
      onClick={() => void haptics.selection()}
      className={cn('group flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-key', active ? 'text-accent-text' : 'text-text-muted')}
    >
      <span className={cn('flex h-8 w-14 items-center justify-center rounded-pill transition-colors duration-(--duration-2) ease-out', active ? 'bg-accent-muted' : 'group-hover:bg-state-hover group-active:bg-state-pressed')}>
        <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
      </span>
      <span className="text-caption font-strong">{t(item.labelKey)}</span>
    </NavLink>
  )
}

function CentreItem({ item, active }: { item: NavItem; active: boolean }) {
  const { t } = useTranslation()
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      aria-current={active ? 'page' : undefined}
      onClick={() => void haptics.selection()}
      className={cn('group relative flex flex-1 cursor-pointer flex-col items-center justify-end gap-0.5 rounded-key pb-2.5', active ? 'text-accent-text' : 'text-text-muted')}
    >
      <span
        className={cn(
          'surface-accent absolute -top-5 left-1/2 flex size-15 -translate-x-1/2 items-center justify-center rounded-full shadow-(--shadow-accent) group-active:bg-(image:--gradient-accent-pressed)',
          active && 'outline-3 outline-offset-2 outline-accent',
        )}
      >
        <Icon aria-hidden size={30} strokeWidth={ICON_STROKE} />
      </span>
      <span className="text-caption font-strong">{t(item.labelKey)}</span>
    </NavLink>
  )
}
