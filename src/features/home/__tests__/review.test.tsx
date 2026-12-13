/** Adversarial review: a failed dashboard read shows errors with Retry (no endless skeletons); grid sizing. */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { upsertWatchSchedule } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { makeTestDb, renderWithProviders, seedAssignment, seedPerson } from '@/test/utils'

import DashboardScreen from '../DashboardScreen'
import { GRID_STYLE, chooseLayout, tileRows } from '../layout'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('Dashboard load failure', () => {
  it('shows the error in the Today and Contract cards with Retry, and recovers', async () => {
    const person = await seedPerson(db)
    await db.run('ALTER TABLE ship_assignment RENAME TO ship_assignment_hidden')
    await renderWithProviders(<DashboardScreen />, { db })
    expect(await screen.findByTestId('home-today-error')).toBeInTheDocument()
    expect(screen.getByTestId('home-contract-error')).toBeInTheDocument()
    expect(document.querySelector('[data-testid="dashboard"] [aria-hidden="true"].skeleton-pulse')).toBeNull()
    await db.run('ALTER TABLE ship_assignment_hidden RENAME TO ship_assignment')
    const contract = await seedAssignment(db, { personId: person.id })
    await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: '4-8' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]!)
    expect(await screen.findByTestId('home-contract-days')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('home-today-error')).toBeNull())
    expect(screen.getByTestId('home-watches')).toBeInTheDocument()
  })
})

describe('tablet grid sizing', () => {
  it('cards size to their content: min-content rows packed at the top, never stretched to the window', () => {
    expect(chooseLayout('expanded', 1152, 1880)).toEqual({ layout: 'grid2' })
    expect(chooseLayout('expanded', 1893, 1152)).toEqual({ layout: 'grid3' })
    for (const style of [GRID_STYLE.grid2, GRID_STYLE.grid3]) {
      expect(style.gridAutoRows).toBe('min-content')
      expect(style.alignContent).toBe('start')
      expect(style.gridTemplateRows).toBeUndefined()
    }
  })

  it('lists 3 rows per status tile on phone and 5 on tablet', () => {
    expect(tileRows('stack')).toBe(3)
    expect(tileRows('grid2')).toBe(5)
    expect(tileRows('grid3')).toBe(5)
  })

  it('reads in data order: today, contract, overdue/expiring, backup, then later-phase (no quick actions card)', () => {
    expect(GRID_STYLE.grid2.gridTemplateAreas).toBe('"today today" "contract contract" "overdue expiring" "backup later"')
    expect(GRID_STYLE.grid3.gridTemplateAreas).toBe('"today today contract" "overdue expiring backup" "later later later"')
    for (const style of [GRID_STYLE.grid2, GRID_STYLE.grid3]) expect(String(style.gridTemplateAreas)).not.toContain('quick')
  })

  it('phone landscape keeps a two-column grid; phones stack', () => {
    expect(chooseLayout('expanded', 835, 347)).toEqual({ layout: 'grid2' })
    expect(chooseLayout('compact', 412, 800)).toEqual({ layout: 'stack' })
  })
})
