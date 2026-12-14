/** Home with ship records: each source keeps its own status words and its own icon. */
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { makeTestDb, renderWithProviders, seedPerson } from '@/test/utils'

import DashboardScreen from '../DashboardScreen'
import { DashboardItemsContext, type DashboardItem, type DashboardItemsProvider } from '../statusProvider'

let db: SqlJsDatabase
beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

const overdue: DashboardItem[] = [
  { id: 'lsa-due:flares', title: 'Hand flares (Bridge): Expiry', source: 'other', shipSource: 'equipment', status: 'expired', daysLeft: -5, href: '/ship/equipment/flares' },
  { id: 'lsa-due:raft', title: 'Liferaft (Boat deck, port): Service', source: 'other', shipSource: 'equipment', status: 'overdue', daysLeft: -3, href: '/ship/equipment/raft' },
  { id: 'survey:se:1', title: 'Safety Equipment: annual survey window', source: 'other', shipSource: 'survey_window', status: 'missed', daysLeft: -2, href: '/ship/certificates/se' },
  { id: 'doc-1', title: 'Advanced fire fighting (AFF)', source: 'certificate', daysLeft: -1, href: '/me/certificates/doc-1' },
]
const expiringSoon: DashboardItem[] = [
  { id: 'checklist:weekly', title: 'Weekly LSA check', source: 'other', shipSource: 'checklist', status: 'never_done', daysLeft: 0, href: '/ship/checklists/weekly' },
  { id: 'ship-cert:ll', title: 'Load Line', source: 'other', shipSource: 'ship_certificate', status: 'expiring_soon', daysLeft: 40, href: '/ship/certificates/ll' },
  { id: 'survey:ss:2', title: 'Safety Radio: annual survey window', source: 'other', shipSource: 'survey_window', status: 'upcoming', daysLeft: 12, href: '/ship/certificates/ss' },
]

const provider: DashboardItemsProvider = {
  overdue: async () => overdue,
  expiringSoon: async () => expiringSoon,
  tracked: async () => 7,
}

describe('Home with ship records', () => {
  it('uses each source’s status words and icon, and lists them with personal documents', async () => {
    await seedPerson(db)
    await renderWithProviders(
      <DashboardItemsContext.Provider value={provider}>
        <DashboardScreen />
      </DashboardItemsContext.Provider>,
      { db },
    )
    const tile = await screen.findByTestId('home-overdue')
    expect(within(tile).getByTestId('home-overdue-count')).toHaveTextContent('4')
    // Pyrotechnics and batteries expire; equipment services fall overdue; documents expire.
    const rows = await screen.findAllByTestId('home-overdue-item')
    const byTitle = (title: string): HTMLElement => rows.find((row) => row.textContent?.includes(title))!
    expect(byTitle('Hand flares')).toHaveTextContent('Expired 5 d ago')
    expect(byTitle('Liferaft')).toHaveTextContent('Overdue 3 d')
    expect(byTitle('Safety Equipment')).toHaveTextContent('Window closed 2 d ago')
    expect(byTitle('Hand flares')).toHaveAttribute('data-source', 'equipment')
    expect(byTitle('Safety Equipment')).toHaveAttribute('data-source', 'survey_window')
    // Every row carries its kind's glyph.
    for (const row of rows.slice(0, 3)) expect(row.querySelector('svg.lucide-life-buoy, svg.lucide-calendar, svg.lucide-file-text')).not.toBeNull()

    const soon = await screen.findAllByTestId('home-expiring-item')
    expect(soon[0]).toHaveTextContent('Not done yet')
    expect(soon[0]!.querySelector('svg.lucide-list-checks')).not.toBeNull()
    expect(soon.find((row) => row.textContent?.includes('Load Line'))).toHaveTextContent('Expires in 40 d')
    expect(soon.find((row) => row.textContent?.includes('Safety Radio'))).toHaveTextContent('Window opens in 12 d')
    expect(screen.queryByTestId('home-overdue-none')).toBeNull()
  })
})
