import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetLockStore, useLockStore } from '@/data/security'
import type * as LayoutModule from '@/lib/layout'
import { PANEL_FIT, type WindowClass } from '@/lib/layout'
import { renderWithProviders } from '@/test/utils'

import { AppShell } from './AppShell'
import { decideBack, readHistoryIndex, runBack } from './backLogic'
import { LockGate, MeGate } from './LockGate'
import { isNavItemActive, isRootPath, NAV_ITEMS } from './navItems'
import { PanelLayout } from './PanelLayout'
import { TopBar } from './TopBar'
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

  it('shows the bottom bar and no sidebar on compact windows', async () => {
    const { db } = await renderWithProviders(<AppShell />)
    const bar = screen.getByTestId('bottom-nav')
    expect(within(bar).getAllByRole('link').map((link) => link.textContent)).toEqual(['Home', 'Planner', 'Navigation', 'Ship', 'Me'])
    expect(screen.queryByTestId('sidebar')).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(6) // skip link + five tabs
    await db.close()
  })

  it.each<WindowClass>(['medium', 'expanded', 'large'])('shows the sidebar and no bottom bar on %s windows', async (cls) => {
    windowClass = cls
    const { db } = await renderWithProviders(<AppShell />)
    const sidebar = screen.getByTestId('sidebar')
    expect(within(sidebar).getAllByRole('link').map((link) => link.textContent)).toEqual(['Home', 'Planner', 'Navigation', 'Ship', 'Me', 'Exam study', 'Settings'])
    expect(screen.queryByTestId('bottom-nav')).toBeNull()
    await db.close()
  })

  it('marks the current tab and titles the bar from the route handle', async () => {
    const { db } = await renderWithProviders(<AppShell />, { route: '/planner' })
    expect(screen.getByRole('link', { name: 'Planner' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
    await db.close()
  })

  it('the raised centre button is Navigation: 60 dp, and it carries aria-current like the others', async () => {
    const { db } = await renderWithProviders(<AppShell />, { route: '/navigation' })
    const centre = within(screen.getByTestId('bottom-nav')).getByRole('link', { name: 'Navigation' })
    expect(centre).toHaveAttribute('aria-current', 'page')
    expect(centre.querySelector('.size-15')).toHaveClass('rounded-full', 'surface-accent', '-top-5')
    expect(centre.closest('li')).toBe(screen.getByTestId('bottom-nav').querySelectorAll('li')[2])
    await db.close()
  })

  it('has one light look: no theme control anywhere in the shell', async () => {
    for (const cls of ['compact', 'large'] as const) {
      windowClass = cls
      const { db } = await renderWithProviders(<AppShell />)
      expect(screen.queryByRole('radiogroup', { name: /theme/i })).toBeNull()
      expect(document.documentElement).not.toHaveAttribute('data-theme')
      cleanup()
      await db.close()
    }
  })

  it('arrow keys move between the sidebar items', async () => {
    windowClass = 'expanded'
    const { db } = await renderWithProviders(<AppShell />)
    const links = within(screen.getByTestId('sidebar')).getAllByRole('link')
    act(() => links[0]?.focus())
    fireEvent.keyDown(links[0] as HTMLElement, { key: 'ArrowDown' })
    expect(links[1]).toHaveFocus()
    fireEvent.keyDown(links[1] as HTMLElement, { key: 'ArrowUp' })
    fireEvent.keyDown(links[0] as HTMLElement, { key: 'ArrowUp' })
    expect(links.at(-1)).toHaveFocus()
    await db.close()
  })

  it('leaves the Settings gear out of the phone app bar on settings routes (Back is there), with no selected box', async () => {
    const { db } = await renderWithProviders(<AppShell />, { route: '/settings/units' })
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull()
    cleanup()
    await db.close()
    const other = await renderWithProviders(<AppShell />, { route: '/planner' })
    const gear = screen.getByRole('button', { name: 'Settings' })
    expect(gear).not.toHaveAttribute('aria-current')
    expect(gear.className).not.toMatch(/bg-accent-muted/)
    await other.db.close()
  })

  it('keeps aria-current on the sidebar Settings link only', async () => {
    windowClass = 'expanded'
    const { db } = await renderWithProviders(<AppShell />, { route: '/settings/units' })
    expect(within(screen.getByTestId('sidebar-footer')).getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
    await db.close()
  })

  it('shows no offline pill (the app is always offline)', async () => {
    const { db } = await renderWithProviders(<AppShell />)
    expect(screen.queryByTestId('offline-badge')).toBeNull()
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

describe('TopBar', () => {
  it('compact with Back: one row, the title centred between Back and an equal space, never split mid-word', () => {
    render(<TopBar title="Backup and restore" onBack={() => undefined} size="compact" />)
    expect(screen.getByTestId('top-bar')).toHaveAttribute('data-rows', '1')
    const title = screen.getByRole('heading', { name: 'Backup and restore' })
    expect(title).toHaveClass('text-title', 'text-center', 'text-balance', 'hyphens-none', '[overflow-wrap:normal]')
    expect(title.className).not.toMatch(/break-words/)
    expect(title.nextElementSibling).toHaveClass('size-12')
  })

  it('two rows on request: the buttons, then the headline title at full width', () => {
    render(<TopBar title="Backup and restore" onBack={() => undefined} trailing={<button>T</button>} size="compact" twoRow />)
    expect(screen.getByTestId('top-bar')).toHaveAttribute('data-rows', '2')
    const title = screen.getByRole('heading', { name: 'Backup and restore' })
    expect(title).toHaveClass('text-headline', 'px-4')
    const row1 = screen.getByRole('button', { name: 'Back' }).parentElement as HTMLElement
    expect(row1.contains(title)).toBe(false)
    expect(within(row1).getByRole('button', { name: 'T' })).toBeInTheDocument()
  })

  it('root tabs (no Back) show a large title on the 16 dp gutter', () => {
    render(<TopBar title="Home" size="compact" />)
    expect(screen.getByTestId('top-bar')).toHaveAttribute('data-rows', '1')
    const title = screen.getByRole('heading', { name: 'Home' })
    expect(title).toHaveClass('text-display')
    expect(title.parentElement).toHaveClass('px-4')
  })

  it('regular (tablet) bars stay one row with a large title', () => {
    render(<TopBar title="Settings" onBack={() => undefined} size="regular" />)
    expect(screen.getByTestId('top-bar')).toHaveAttribute('data-rows', '1')
    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveClass('text-display')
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

describe('AppShell on phone sub-screens', () => {
  it('leaves the bottom bar out where Back is shown, so the form has the whole height', async () => {
    windowClass = 'compact'
    const { db } = await renderWithProviders(<AppShell />, { route: '/settings/units', routes: [{ path: '/settings/units', element: <AppShell />, handle: { showBack: true } }] })
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
    expect(screen.queryByTestId('bottom-nav')).toBeNull()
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

  it('fits two panels only from 800 dp, three from 1400 dp', () => {
    expect(PANEL_FIT).toEqual({ two: 800, three: 1400 })
    expect(panelCapacity('compact', false, false)).toBe(1)
    expect(panelCapacity('medium', false, false)).toBe(1)
    expect(panelCapacity('medium', true, false)).toBe(2)
    expect(panelCapacity('expanded', true, false)).toBe(2)
    expect(panelCapacity('large', true, false)).toBe(2)
    expect(panelCapacity('large', true, true)).toBe(3)
  })

  it('picks the panels for a capacity', () => {
    expect(visiblePanels(1, all)).toEqual(['list'])
    expect(visiblePanels(1, all, 'detail')).toEqual(['detail'])
    expect(visiblePanels(2, all)).toEqual(['list', 'detail'])
    expect(visiblePanels(3, all)).toEqual(['list', 'detail', 'tool'])
    expect(visiblePanels(3, { list: true, detail: false, tool: false })).toEqual(['list'])
  })

  it('sizes the list panel clamp(320, 28vw, 440)', () => {
    render(<PanelLayout panels={2} list={<p>L</p>} detail={<p>D</p>} />)
    expect(screen.getByText('L').closest('[data-panel]')).toHaveClass('w-[clamp(320px,28vw,440px)]')
  })

  it('focusDetailOnChange: a new detail key moves focus to the detail heading (two panels only, not on mount)', () => {
    const view = (key: string) => <PanelLayout panels={2} detailKey={key} focusDetailOnChange list={<button>row</button>} detail={<h2>Record {key}</h2>} />
    const { rerender } = render(view('a'))
    expect(document.activeElement).toBe(document.body)
    rerender(view('b'))
    const heading = screen.getByRole('heading', { name: 'Record b' })
    expect(heading).toHaveFocus()
    expect(heading).toHaveAttribute('tabindex', '-1')
    cleanup()
    const single = (key: string) => <PanelLayout panels={1} compactPanel="detail" detailKey={key} focusDetailOnChange detail={<h2>One {key}</h2>} />
    const again = render(single('a'))
    again.rerender(single('b'))
    expect(screen.getByRole('heading', { name: 'One b' })).not.toHaveFocus()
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
