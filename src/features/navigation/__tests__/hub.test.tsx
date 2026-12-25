/**
 * The Navigation hub: the fixed cross-check sentence word for word, the seven tools (and the settings) as
 * rows in three list containers, each opening its tool; no icon cards, no buttons dressed as cards.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import enCommon from '@/i18n/locales/en/common.json'
import { renderWithProviders } from '@/test/utils'

import NavigationScreen from '../NavigationScreen'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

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

describe('Navigation hub', () => {
  it('carries the cross-check sentence word for word and lists every tool, each opening its screen', async () => {
    const { db, router } = await renderWithProviders(<NavigationScreen />, { route: '/navigation' })
    const page = await screen.findByTestId('nav-landing')
    expect(page).toHaveAttribute('data-page-container', 'wide')
    expect(enCommon.disclaimer.crossCheck).toBe("Cross-check only. Doesn't replace official methods, publications or ECDIS.")
    expect(screen.getByTestId('nav-disclaimer')).toHaveTextContent(enCommon.disclaimer.crossCheck)
    expect(screen.getByTestId('nav-disclaimer')).toHaveAttribute('role', 'note')
    const titles = ['Sight reduction (LOP)', 'Fix from sights', 'Gyro error: Sun azimuth', 'Gyro error: amplitude', 'Gyro error: star or planet', 'Almanac', 'Log']
    for (const title of titles) expect(screen.getByText(title)).toBeInTheDocument()
    // Five groups, each one list container; every row has a description and a chevron, nothing else.
    const lists = screen.getAllByRole('list')
    expect(lists).toHaveLength(5)
    expect(lists.flatMap((l) => within(l).getAllByRole('button'))).toHaveLength(16)
    fireEvent.click(screen.getByText('Gyro error: amplitude'))
    expect(router.state.location.pathname).toBe('/navigation/amplitude')
    await db.close()
  })

  it('tablet: the five groups sit in the page grid (three across from 1400 dp)', async () => {
    tabletWindow()
    const { db } = await renderWithProviders(<NavigationScreen />, { route: '/navigation' })
    const page = await screen.findByTestId('nav-landing')
    expect(page.className).toMatch(/min-\[1400px\]:grid-cols-3/)
    expect(page.querySelectorAll('[data-testid^="nav-group-"]')).toHaveLength(5)
    await db.close()
  })
})
