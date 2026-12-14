/** Planner and Navigation landings: honest static entries, one notice, the fixed cross-check note in it. */
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import enCommon from '@/i18n/locales/en/common.json'
import { renderWithProviders } from '@/test/utils'

import NavigationScreen from '@/features/navigation/NavigationScreen'
import PlannerScreen from '../PlannerScreen'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** A tablet-landscape window (1973 dp wide): every min-width query matches. */
function tabletWindow(): void {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: /min-width/.test(query),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  )
}

describe('Planner and Navigation landings', () => {
  it('Planner: one compact notice, the wide hub page, static entries in one list container without chips or targets', async () => {
    const { db } = await renderWithProviders(<PlannerScreen />)
    const page = await screen.findByTestId('planner-empty')
    // A hub uses the width (polish review #1): the wide page grid, never the form width.
    expect(page).toHaveAttribute('data-page-container', 'wide')
    expect(page.className).not.toMatch(/mx-auto/)
    expect(page.querySelectorAll('[data-notice]')).toHaveLength(1)
    const list = screen.getByRole('list', { name: 'Planner tools' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(list.querySelectorAll('[data-status], [data-tag], button, a, [tabindex]')).toHaveLength(0)
    expect(within(list).getByText('Duties and tasks')).toBeInTheDocument()
    expect(list.textContent).not.toMatch(/LSA|FFA|Maintenance|Inspections/)
    // Phone: one list container from the kit, never a card per row and no hand-written shadow.
    expect(list).toHaveAttribute('data-tool-list', 'rows')
    expect(page.innerHTML).not.toMatch(/--shadow-1\b/)
    // The live readout strip (UTC, ship time, next watch) is there for tablets.
    expect(screen.getByTestId('clock-strip')).toBeInTheDocument()
    await db.close()
  })

  it('Navigation: one notice with the arrival note and the cross-check sentence word for word, six static tools', async () => {
    const { db } = await renderWithProviders(<NavigationScreen />)
    const page = await screen.findByTestId('nav-landing')
    expect(page).toHaveAttribute('data-page-container', 'wide')
    // One notice, never two stacked frames (polish review #7); the sentence sits inside it unchanged.
    expect(page.querySelectorAll('[data-notice]')).toHaveLength(1)
    const notice = screen.getByTestId('nav-notice')
    expect(notice).toHaveTextContent('These tools arrive in app updates')
    expect(notice).toHaveAttribute('role', 'note')
    expect(within(notice).getByTestId('nav-disclaimer')).toHaveTextContent(enCommon.disclaimer.crossCheck)
    expect(enCommon.disclaimer.crossCheck).toBe("Cross-check only. Doesn't replace official methods, publications or ECDIS.")
    const list = screen.getByRole('list', { name: 'Tools' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(6)
    expect(within(list).queryByText('Coming')).toBeNull()
    expect(list.querySelectorAll('[data-status], [data-tag], button, a, [tabindex], svg.lucide-chevron-right')).toHaveLength(0)
    await db.close()
  })

  it('tablet: the tools become a page grid of plain items (no icon cards, no raised tiles)', async () => {
    tabletWindow()
    const { db } = await renderWithProviders(<NavigationScreen />)
    const list = await screen.findByRole('list', { name: 'Tools' })
    expect(list).toHaveAttribute('data-tool-list', 'grid')
    expect(list).toHaveAttribute('data-page-grid', '3')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(6)
    for (const item of items) {
      expect(item.className).not.toMatch(/shadow|bg-surface|rounded-card/)
    }
    await db.close()
  })
})
