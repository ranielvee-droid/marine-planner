import { Suspense, useCallback, useEffect, useRef, useState, type UIEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router'

import { cn } from '@/design/cn'
import { IconButton, ThemeToggleButton } from '@/design/components'
import { Settings } from '@/design/icons'
import { useWindowClass } from '@/lib/layout'

import { BottomNav } from './BottomNav'
import { NavRail } from './NavRail'
import { OfflineBadge } from './OfflineBadge'
import { QuickAddButton } from './QuickAddButton'
import { RouteFallback } from './RouteFallback'
import { TopBar } from './TopBar'
import { useRouteHandle } from './routeHandle'
import { useSoftKeyboardOpen } from './useSoftKeyboardOpen'
import { readHistoryIndex } from './backLogic'

/**
 * The adaptive shell (DESIGN.md §8):
 * - compact (< 600): app bar (theme toggle + settings) + content + bottom navigation;
 * - medium and wider: navigation rail (theme toggle + settings in its footer) + app bar + content.
 * Screens that want two or three panels use <PanelLayout/> inside the content area.
 * The content area is the scroll container; the bars never scroll.
 */
export function AppShell() {
  const { t } = useTranslation()
  const windowClass = useWindowClass()
  const compact = windowClass === 'compact'
  const handle = useRouteHandle()
  const keyboardOpen = useSoftKeyboardOpen()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Scroll state belongs to one screen: a new path starts with a flat app bar.
  const [scrollState, setScrollState] = useState({ path: pathname, scrolled: false })
  const scrolled = scrollState.path === pathname && scrollState.scrolled
  const mainRef = useRef<HTMLElement>(null)

  // A new screen starts at the top.
  useEffect(() => {
    mainRef.current?.scrollTo?.({ top: 0 })
  }, [pathname])

  const onScroll = useCallback(
    (event: UIEvent<HTMLElement>) => {
      const next = event.currentTarget.scrollTop > 0
      setScrollState((prev) => (prev.path === pathname && prev.scrolled === next ? prev : { path: pathname, scrolled: next }))
    },
    [pathname],
  )

  const onBack = useCallback(() => {
    const idx = readHistoryIndex()
    if (idx !== null && idx > 0) void navigate(-1)
    else void navigate('/', { replace: true })
  }, [navigate])

  const title = handle.titleKey ? t(handle.titleKey) : t('app.name')
  const barControls = (
    <>
      <ThemeToggleButton size="lg" />
      <IconButton icon={Settings} label={t('shell:nav.settings')} size="lg" onClick={() => void navigate('/settings')} />
    </>
  )
  // Compact: the app bar holds the theme toggle and Settings. Wider: the rail footer does, except
  // on short windows (< 600 tall) where the footer is hidden and the app bar takes them back.
  const trailing = compact ? (
    barControls
  ) : (
    <>
      <OfflineBadge />
      <div className="hidden items-center gap-2 [@media(max-height:599px)]:flex">{barControls}</div>
    </>
  )

  return (
    <div data-testid="app-shell" data-window-class={windowClass} className="flex h-dvh w-full overflow-hidden bg-bg">
      {compact ? null : <NavRail top={handle.fab ? <QuickAddButton placement="rail" /> : null} />}
      <div className="flex min-w-0 flex-1 flex-col">
        {handle.hideTopBar ? null : (
          <TopBar title={title} onBack={handle.showBack ? onBack : undefined} trailing={trailing} scrolled={scrolled} size={compact ? 'compact' : 'regular'} />
        )}
        <main
          ref={mainRef}
          id="main"
          onScroll={onScroll}
          className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-pb-24', compact ? 'px-safe' : 'pr-safe')}
        >
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </main>
        {compact && !keyboardOpen ? <BottomNav /> : null}
      </div>
      {compact && handle.fab && !keyboardOpen ? <QuickAddButton placement="fab" /> : null}
    </div>
  )
}
