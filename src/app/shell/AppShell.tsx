import { Suspense, useCallback, useEffect, useRef, useState, type UIEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useNavigate } from 'react-router'

import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { IconButton } from '@/design/components'
import { Settings } from '@/design/icons'
import { SIDEBAR_FULL, useMinHeight, useMinWidth, useWindowClass } from '@/lib/layout'

import { BottomNav } from './BottomNav'
import { QuickAddButton } from './QuickAddButton'
import { RouteFallback } from './RouteFallback'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { PageTitleProvider } from './pageTitle'
import { usePanelCapacity } from './panels'
import { resolveShowBack, useRouteHandle } from './routeHandle'
import { useSoftKeyboardOpen } from './useSoftKeyboardOpen'
import { readHistoryIndex } from './backLogic'

/**
 * The adaptive shell (DESIGN.md §8):
 * - compact (< 600): app bar + content + the bottom bar. A sub-screen (one with Back) leaves the bottom bar
 *   out, so its form or result has the whole height;
 * - medium and wider: the sidebar (narrow under 960 dp or on a short window) + app bar + content.
 * Screens that want two or three panels use <PanelLayout/> inside the content area.
 * The content area is the scroll container; the bars never scroll. It clips sideways overflow so
 * one over-wide child cannot pan the whole page. The shell root is positioned and `overflow: clip`, so
 * a stray absolutely positioned descendant is clipped by it and can never make the document (or the
 * shell itself, even programmatically) scroll.
 * A visually hidden "Skip to content" link is the first focusable element, and each new path moves
 * focus to the screen title (or the content area when the app bar is hidden) without scrolling.
 */
export function AppShell() {
  const { t } = useTranslation()
  const windowClass = useWindowClass()
  const compact = windowClass === 'compact'
  const roomForFull = useMinWidth(SIDEBAR_FULL.width)
  const tallForFull = useMinHeight(SIDEBAR_FULL.height)
  const handle = useRouteHandle()
  const keyboardOpen = useSoftKeyboardOpen()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Scroll state belongs to one screen: a new path starts with a flat app bar.
  const [scrollState, setScrollState] = useState({ path: pathname, scrolled: false })
  const scrolled = scrollState.path === pathname && scrollState.scrolled
  const mainRef = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const firstPath = useRef(pathname)
  const singlePanel = usePanelCapacity() === 1
  const settingsActive = pathname === '/settings' || pathname.startsWith('/settings/')

  // A new screen starts at the top.
  useEffect(() => {
    mainRef.current?.scrollTo?.({ top: 0 })
  }, [pathname])

  // A new screen announces itself: focus its title (screen readers read it), else the content area.
  // Not on first mount, where focus belongs to the document start (and the skip link).
  useEffect(() => {
    if (firstPath.current === pathname) return
    firstPath.current = ''
    // A two-pane screen that already moved focus into its detail (PanelLayout focusDetailOnChange) keeps it.
    if (document.activeElement instanceof HTMLElement && document.activeElement.closest('[data-panel="detail"]')) return
    const target = titleRef.current ?? mainRef.current
    target?.focus({ preventScroll: true })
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

  const routeTitle = handle.titleKey ? t(handle.titleKey) : t('app.name')
  // On a Settings route the app bar leaves the gear out: the screen is already there (and on phone
  // Back is present). "Current" is marked only by the sidebar, which keeps aria-current.
  // Compact: the app bar holds Settings. Wider: the sidebar's foot does, except on short windows (< 600 tall).
  const settingsButton = settingsActive ? null : (
    <IconButton
      icon={Settings}
      label={t('shell:nav.settings')}
      variant="outlined"
      onClick={() => {
        void haptics.selection()
        void navigate('/settings')
      }}
    />
  )
  const showBack = resolveShowBack(handle.showBack, { compact, singlePanel })
  const trailing = compact ? (showBack ? null : settingsButton) : settingsButton ? <div className="hidden [@media(max-height:599px)]:block">{settingsButton}</div> : null

  // A single-pane detail screen may own the large title (usePageTitle): its record name replaces the
  // section name in the app bar, so the bar and the content never stack two large titles.
  return <PageTitleProvider>{(pageTitle) => renderShell(pageTitle ?? routeTitle)}</PageTitleProvider>

  function renderShell(title: string) {
    return (
      <div data-testid="app-shell" data-window-class={windowClass} className="relative flex h-dvh max-h-full w-full overflow-clip bg-bg">
        <a
          href="#main"
          onClick={(event) => {
            // Hash routing (file: origins) would read #main as a route: move focus by hand.
            event.preventDefault()
            mainRef.current?.focus()
          }}
          className="fixed top-[calc(env(safe-area-inset-top)+8px)] left-[calc(env(safe-area-inset-left)+8px)] z-50 inline-flex min-h-12 items-center rounded-button bg-surface-overlay px-4 text-label font-strong text-text shadow-(--shadow-soft-overlay) not-focus:sr-only"
        >
          {t('shell:skipToContent')}
        </a>
        {compact ? null : <Sidebar narrow={!(roomForFull && tallForFull)} top={handle.fab ? <QuickAddButton placement="rail" /> : null} />}
        <div className="flex min-w-0 flex-1 flex-col">
          {handle.hideTopBar ? null : (
            <TopBar
              title={title}
              titleRef={titleRef}
              onBack={showBack ? onBack : undefined}
              trailing={trailing}
              scrolled={scrolled}
              size={compact ? 'compact' : 'regular'}
            />
          )}
          <main
            ref={mainRef}
            id="main"
            tabIndex={-1}
            onScroll={onScroll}
            className={cn('min-h-0 flex-1 overflow-x-clip overflow-y-auto overscroll-contain scroll-pb-28 outline-none', compact ? 'px-safe' : 'pr-safe', compact && showBack && 'pb-safe')}
          >
            <Suspense fallback={<RouteFallback />}>
              <Outlet />
            </Suspense>
          </main>
          {compact && !showBack && !keyboardOpen ? <BottomNav /> : null}
        </div>
        {compact && handle.fab && !keyboardOpen ? <QuickAddButton placement="fab" /> : null}
      </div>
    )
  }
}
