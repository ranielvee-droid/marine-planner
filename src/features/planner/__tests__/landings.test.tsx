/** Planner and Navigation landings: honest static entries, one notice, the fixed cross-check note. */
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import enCommon from '@/i18n/locales/en/common.json'
import { renderWithProviders } from '@/test/utils'

import NavigationScreen from '@/features/navigation/NavigationScreen'
import PlannerScreen from '../PlannerScreen'

afterEach(() => cleanup())

describe('Planner and Navigation landings', () => {
  it('Planner: one compact notice, left-aligned form width, static entries without chips or targets', async () => {
    const { db } = await renderWithProviders(<PlannerScreen />)
    const page = await screen.findByTestId('planner-empty')
    expect(page).toHaveAttribute('data-page-container', 'form')
    expect(page.className).not.toMatch(/mx-auto/)
    expect(page.querySelectorAll('[data-notice]')).toHaveLength(1)
    const list = screen.getByRole('list', { name: 'Planner tools' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    expect(list.querySelectorAll('[data-status], [data-tag], button, a, [tabindex]')).toHaveLength(0)
    expect(within(list).getByText('Duties and tasks')).toBeInTheDocument()
    await db.close()
  })

  it('Navigation: the arrival notice and the cross-check note word for word, six static tools', async () => {
    const { db } = await renderWithProviders(<NavigationScreen />)
    const page = await screen.findByTestId('nav-landing')
    expect(page).toHaveAttribute('data-page-container', 'form')
    expect(screen.getByTestId('nav-notice')).toHaveTextContent('These tools arrive in app updates')
    expect(screen.getByTestId('nav-disclaimer')).toHaveTextContent(enCommon.disclaimer.crossCheck)
    const list = screen.getByRole('list', { name: 'Tools' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(6)
    expect(within(list).queryByText('Coming')).toBeNull()
    expect(list.querySelectorAll('[data-status], [data-tag], button, a, [tabindex], svg.lucide-chevron-right')).toHaveLength(0)
    await db.close()
  })
})
