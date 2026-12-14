import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getSetting } from '@/data/repositories'
import { AlertsSection } from '@/features/settings/sections/AlertsSection'
import { makeTestDb, renderWithProviders } from '@/test/utils'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('Settings › Alerts: Ship equipment and certificates', () => {
  it('switches the three ship alerts and saves the "due soon" windows, each marked verify', async () => {
    await renderWithProviders(<AlertsSection />, { db })
    const group = await screen.findByTestId('settings-ship-alerts')
    expect(within(group).getByText('Ship equipment and certificates')).toBeInTheDocument()
    expect(within(group).getAllByText(/Verify against your PMS/)).toHaveLength(2)

    fireEvent.click(within(group).getByRole('switch', { name: /Survey windows/ }))
    await waitFor(async () => expect((await getSetting(db, 'shipAlerts')).surveyWindows).toBe(false))

    const short = within(screen.getByTestId('ship-short-window-choices'))
    expect(short.getByRole('radio', { name: '1 month' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(short.getByRole('radio', { name: '2 months' }))
    fireEvent.click(within(screen.getByTestId('ship-long-window-choices')).getByRole('radio', { name: '6 months' }))
    await waitFor(async () => expect((await getSetting(db, 'shipAlerts')).dueSoon).toEqual({ shortIntervalMonths: 2, longMonths: 6 }))
    expect((await getSetting(db, 'shipAlerts')).equipment).toBe(true)
  })
})
