/** Adversarial review: a failed dashboard read shows errors with Retry (no endless skeletons); grid sizing. */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { upsertWatchSchedule } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { makeTestDb, renderWithProviders, seedAssignment, seedPerson } from '@/test/utils'

import DashboardScreen from '../DashboardScreen'
import { GRID_STYLE, chooseLayout } from '../layout'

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
  it('portrait tablet fits the window without stretching cards (content-height rows that may shrink)', () => {
    expect(chooseLayout('expanded', 1152, 1880)).toEqual({ layout: 'grid2', fit: true })
    expect(GRID_STYLE.grid2.fit.gridTemplateRows).toBe('repeat(4, minmax(0, auto))')
    expect(GRID_STYLE.grid2.fit.alignContent).toBe('start')
  })

  it('phone landscape keeps a scrolling grid; phones stack', () => {
    expect(chooseLayout('expanded', 835, 347)).toEqual({ layout: 'grid2', fit: false })
    expect(chooseLayout('compact', 412, 800)).toEqual({ layout: 'stack', fit: false })
  })
})
