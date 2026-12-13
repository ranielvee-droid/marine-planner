import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetLockStore, useLockStore } from '@/data/security'
import { useThemeStore } from '@/design/theme'
import type * as LayoutModule from '@/lib/layout'
import type { WindowClass } from '@/lib/layout'
import { renderWithProviders } from '@/test/utils'

import { AppShell } from './AppShell'
import { decideBack, readHistoryIndex, runBack } from './backLogic'
import { LockGate, MeGate } from './LockGate'
import { isNavItemActive, isRootPath, NAV_ITEMS } from './navItems'
import { PanelLayout } from './PanelLayout'
import { panelCapacity, visiblePanels } from './panels'
import { mergeHandles, resolveShowBack } from './routeHandle'

let windowClass: WindowClass = 'compact'
vi.mock('@/lib/layout', async (importOriginal) => {
  const actual = await importOriginal<typeof LayoutModule>()
  return { ...actual, useWindowClass: () => windowClass }
})

vi.mock('@/data/security/pin', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  hasPin: async () => true,
  verifyPin: async (pin: string) => pin === '2580',
}))
vi.mock('@/data/security/biometric', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getBiometricAvailability: async () => ({ available: false, code: 'unsupported-platform' }),
}))

afterEach(() => {
  cleanup()
  resetLockStore()
})

describe('AppShell', () => {
  beforeEach(() => {
    windowClass = 'compact'
  })

  it('shows the bottom navigation and no rail on compact windows', async () => {
    const { db } = await renderWithProviders(<AppShell />)
    expect(screen.getByTestId('bottom-nav')).toBeInTheDocument()
    expect(screen.queryByTestId('nav-rail')).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(6) // skip link + five tabs
    await db.close()
  })

  it.each<WindowClass>(['medium', 'expanded', 'large'])('shows the navigation rail and no bottom bar on %s windows', async (cls) => {
    windowClass = cls
    const { db } = await renderWithProviders(<AppShell />)
    expect(screen.getByTestId('nav-rail')).toBeInTheDocument()
    expect(screen.queryByTestId('bottom-nav')).toBeNull()
    await db.close()
  })

  it('marks the current tab and titles the bar from the route handle', async () => {
    const { db } = await renderWithProviders(<AppShell />, { route: '/planner' })
    expect(screen.getByRole('link', { name: 'Planner' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
    await db.close()
  })

  it('reaches every theme with one tap on the app-bar radiogroup (compact: icon-only, named)', async () => {
    useThemeStore.getState().setTheme('day')
    const { db } = await renderWithProviders(<AppShell />)
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Night red theme' }))
    expect(document.documentElement.dataset.theme).toBe('night')
    expect(screen.getByRole('radio', { name: 'Night red theme' })).toHaveAttribute('aria-checked', 'true')
    // Leaving Night goes straight to the chosen theme, never through Day.
    fireEvent.click(screen.getByRole('radio', { name: 'Dark theme' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    fireEvent.click(screen.getByRole('radio', { name: 'Day theme' }))
    expect(document.documentElement.dataset.theme).toBe('day')
    await db.close()
  })

  it('puts a labelled vertical theme switcher in the rail footer', async () => {
    windowClass = 'expanded'
    useThemeStore.getState().setTheme('dark')
    const { db } = await renderWithProviders(<AppShell />)
    const footer = screen.getByTestId('rail-footer')
    const night = within(footer).getByRole('radio', { name: 'Night red' })
    expect(night).toHaveTextContent('Night red')
    fireEvent.click(night)
    expect(document.documentElement.dataset.theme).toBe('night')
    await db.close()
  })

  it('marks the phone Settings action as current on settings routes', async () => {
    const { db } = await renderWithProviders(<AppShell />, { route: '/settings/units' })
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
    await db.close()
  })

  it('offers a skip-to-content link first', async () => {
    const { db } = await renderWithProviders(<AppShell />)
    const links = screen.getAllByRole('link')
    expect(links[0]).toHaveTextContent('Skip to content')
    fireEvent.click(links[0] as HTMLElement)
    expect(document.activeElement).toBe(document.getElementById('main'))
    await db.close()
  })
})

describe('AppShell and the soft keyboard', () => {
  it('hides the phone bottom bar while a text field is focused and the window shrank (IME open)', async () => {
    windowClass = 'compact'
    const tall = window.innerHeight
    const { db } = await renderWithProviders(
      <>
        <input aria-label="probe" />
        <AppShell />
      </>,
    )
    expect(screen.getByTestId('bottom-nav')).toBeInTheDocument()
    const input = screen.getByLabelText('probe')
    act(() => input.focus())
    expect(screen.getByTestId('bottom-nav')).toBeInTheDocument() // a hardware keyboard: no shrink, bar stays
    act(() => {
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: tall - 300 })
      window.dispatchEvent(new Event('resize'))
    })
    expect(screen.queryByTestId('bottom-nav')).toBeNull()
    act(() => {
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: tall })
      window.dispatchEvent(new Event('resize'))
    })
    expect(screen.getByTestId('bottom-nav')).toBeInTheDocument()
    await db.close()
  })
})

describe('route handles and nav items', () => {
  it('merges handles with the deepest route winning per field', () => {
    expect(mergeHandles([{ titleKey: 'a', showBack: false }, undefined, { titleKey: 'b', fab: true }])).toEqual({ titleKey: 'b', showBack: false, fab: true })
  })

  it('resolves conditional Back: settings hub on phones only, sections while one panel fits', () => {
    expect(resolveShowBack('compact', { compact: true, singlePanel: true })).toBe(true)
    expect(resolveShowBack('compact', { compact: false, singlePanel: true })).toBe(false)
    expect(resolveShowBack('single-panel', { compact: false, singlePanel: true })).toBe(true)
    expect(resolveShowBack('single-panel', { compact: false, singlePanel: false })).toBe(false)
    expect(mergeHandles([{ showBack: 'compact' }, { showBack: 'single-panel' }]).showBack).toBe('single-panel')
  })

  it('activates Home only on /, other tabs on their sub-paths', () => {
    const [home, planner] = NAV_ITEMS
    expect(home && isNavItemActive(home, '/')).toBe(true)
    expect(home && isNavItemActive(home, '/planner')).toBe(false)
    expect(planner && isNavItemActive(planner, '/planner/watch')).toBe(true)
    expect(isRootPath('/ship/')).toBe(true)
    expect(isRootPath('/settings')).toBe(false)
  })
})

describe('PanelLayout', () => {
  const all = { list: true, detail: true, tool: true }

  it('fits two panels only from 800 dp (rail 80 + 2 x 360), three from large', () => {
    expect(panelCapacity('compact', false)).toBe(1)
    expect(panelCapacity('medium', false)).toBe(1)
    expect(panelCapacity('medium', true)).toBe(2)
    expect(panelCapacity('expanded', true)).toBe(2)
    expect(panelCapacity('large', true)).toBe(3)
  })

  it('picks the panels for a capacity', () => {
    expect(visiblePanels(1, all)).toEqual(['list'])
    expect(visiblePanels(1, all, 'detail')).toEqual(['detail'])
    expect(visiblePanels(2, all)).toEqual(['list', 'detail'])
    expect(visiblePanels(3, all)).toEqual(['list', 'detail', 'tool'])
    expect(visiblePanels(3, { list: true, detail: false, tool: false })).toEqual(['list'])
  })

  it('renders the panel count it decides, and stacks on compact when asked', () => {
    const { rerender } = render(<PanelLayout panels={3} list={<p>L</p>} detail={<p>D</p>} tool={<p>T</p>} />)
    expect(screen.getByTestId('panel-layout')).toHaveAttribute('data-panels', '3')
    rerender(<PanelLayout panels={2} list={<p>L</p>} detail={<p>D</p>} tool={<p>T</p>} />)
    expect(screen.getByTestId('panel-layout')).toHaveAttribute('data-panels', '2')
    expect(screen.queryByText('T')).toBeNull()
    rerender(<PanelLayout panels={1} list={<p>L</p>} detail={<p>D</p>} stackOnCompact={['detail', 'list']} />)
    expect(screen.getByTestId('panel-layout')).toHaveAttribute('data-panels', '2')
    expect(screen.getByText('D').compareDocumentPosition(screen.getByText('L')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('Back handling', () => {
  it('closes the top overlay first and does nothing else', () => {
    const navigate = vi.fn()
    const minimize = vi.fn()
    const decision = decideBack({ pathname: '/settings', historyIndex: 3, closeTopOverlay: () => true })
    runBack(decision, { navigate, minimize })
    expect(decision.type).toBe('closed-overlay')
    expect(navigate).not.toHaveBeenCalled()
    expect(minimize).not.toHaveBeenCalled()
  })

  it('minimises at a root tab instead of trapping the user', () => {
    const navigate = vi.fn()
    const minimize = vi.fn()
    runBack(decideBack({ pathname: '/planner', historyIndex: 4, closeTopOverlay: () => false }), { navigate, minimize })
    expect(minimize).toHaveBeenCalledOnce()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('goes back in history on a sub-screen, or Home when opened directly', () => {
    const navigate = vi.fn()
    const minimize = vi.fn()
    runBack(decideBack({ pathname: '/settings/units', historyIndex: 2, closeTopOverlay: () => false }), { navigate, minimize })
    expect(navigate).toHaveBeenLastCalledWith(-1)
    runBack(decideBack({ pathname: '/settings/units', historyIndex: 0, closeTopOverlay: () => false }), { navigate, minimize })
    expect(navigate).toHaveBeenLastCalledWith('/', { replace: true })
  })

  it('reads the router history index safely', () => {
    expect(readHistoryIndex({ idx: 3, key: 'k' })).toBe(3)
    expect(readHistoryIndex(null)).toBeNull()
    expect(readHistoryIndex({ idx: 'x' })).toBeNull()
  })
})

describe('Back on onboarding', () => {
  const noOverlay = () => false
  it('leaves the app from the first step, whatever the history', () => {
    expect(decideBack({ pathname: '/onboarding', historyIndex: 3, closeTopOverlay: noOverlay })).toEqual({ type: 'minimize' })
    expect(decideBack({ pathname: '/onboarding/welcome/', historyIndex: 0, closeTopOverlay: noOverlay })).toEqual({ type: 'minimize' })
  })
  it('walks back through later steps, and never opens Home without a profile', () => {
    expect(decideBack({ pathname: '/onboarding/ship', historyIndex: 2, closeTopOverlay: noOverlay })).toEqual({ type: 'back' })
    expect(decideBack({ pathname: '/onboarding/ship', historyIndex: 0, closeTopOverlay: noOverlay })).toEqual({ type: 'minimize' })
    expect(decideBack({ pathname: '/onboarding/pin', historyIndex: 0, closeTopOverlay: noOverlay })).toEqual({ type: 'home' })
  })
})

describe('LockGate and MeGate', () => {
  async function typePin(pin: string): Promise<void> {
    await screen.findByTestId('pin-submit')
    for (const d of pin) fireEvent.click(screen.getByRole('button', { name: d }))
    fireEvent.click(screen.getByTestId('pin-submit'))
  }

  it('covers the app while `app` is locked and opens after the right PIN', async () => {
    act(() => useLockStore.getState().lock('app'))
    const { db } = await renderWithProviders(
      <LockGate>
        <p>content</p>
      </LockGate>,
    )
    expect(screen.getByTestId('lock-gate')).toBeInTheDocument()
    await typePin('2580')
    await waitFor(() => expect(useLockStore.getState().locked.app).toBe(false))
    expect(screen.getByText('content')).toBeInTheDocument()
    expect(screen.queryByTestId('lock-gate')).toBeNull()
    await db.close()
  })

  it('unlocks `me` through MeGate and then shows the Me screens', async () => {
    act(() => useLockStore.getState().lock('me'))
    const { db } = await renderWithProviders(
      <MeGate>
        <p>me screens</p>
      </MeGate>,
    )
    expect(screen.queryByText('me screens')).toBeNull()
    await typePin('2580')
    expect(await screen.findByText('me screens')).toBeInTheDocument()
    expect(useLockStore.getState().locked.me).toBe(false)
    await db.close()
  })
})
