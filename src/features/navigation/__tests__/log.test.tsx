/** The navigation log: list newest first, filter by kind, open an entry with its working, delete after a confirm. */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createNavLogEntry, listNavLog } from '@/data/repositories/navLog'
import { useToastStore } from '@/design/components'
import * as astro from '@/lib/astro'
import { makeTestDb, renderWithProviders } from '@/test/utils'

import { loadAstro } from '../astro'
import { buildDemoLogEntries } from '../demoLog'
import LogScreen from '../tools/LogScreen'

let db: SqlJsDatabase

beforeAll(async () => {
  await loadAstro()
})
beforeEach(async () => {
  db = await makeTestDb()
  for (const e of buildDemoLogEntries(astro)) await createNavLogEntry(db, e)
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  await db.close()
})

const routes = [
  { path: '/navigation/log', element: <LogScreen /> },
  { path: '/navigation/log/:entryId', element: <LogScreen /> },
]

describe('LogScreen (phone)', () => {
  it('lists every saved result, filters by kind, opens one with its working and deletes it after a confirm', async () => {
    const { router } = await renderWithProviders(<LogScreen />, { db, route: '/navigation/log', routes })
    const list = await screen.findByTestId('nav-log-list')
    expect(within(list).getAllByTestId('nav-log-row')).toHaveLength(7)
    // Newest observation first (the amplitude of 10 Aug 2026).
    expect(within(list).getAllByTestId('nav-log-row')[0]).toHaveAttribute('data-kind', 'amplitude')
    fireEvent.click(within(screen.getByTestId('nav-log-filter')).getByRole('radio', { name: /Sights/ }))
    await waitFor(() => expect(within(screen.getByTestId('nav-log-list')).getAllByTestId('nav-log-row')).toHaveLength(3))
    const sun = within(screen.getByTestId('nav-log-list')).getByText('Sun sight')
    expect(within(screen.getByTestId('nav-log-list')).getAllByTestId('nav-log-result')[0]).toHaveTextContent(/4\.1\snm\sTOWARD/)
    fireEvent.click(sun)
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/navigation\/log\/.+/))
    const detail = await screen.findByTestId('nav-log-detail')
    expect(detail).toHaveAttribute('data-kind', 'sight')
    // The full working is open: the corrections table first.
    expect(within(detail).getAllByRole('table')[0]?.closest('section')).toHaveAttribute('data-group', 'corrections')
    fireEvent.click(within(detail).getByTestId('nav-log-delete'))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Delete this entry?')
    fireEvent.click(within(dialog).getByTestId('nav-log-delete-confirm'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/navigation/log'))
    expect(await listNavLog(db)).toHaveLength(6)
  })

  it('an empty log names the next step', async () => {
    const empty = await makeTestDb()
    await renderWithProviders(<LogScreen />, { db: empty, route: '/navigation/log', routes })
    const state = await screen.findByTestId('nav-log-empty')
    expect(state).toHaveTextContent('No saved results yet')
    expect(within(state).getByRole('button', { name: 'Reduce a sight' })).toBeInTheDocument()
    await empty.close()
  })
})
