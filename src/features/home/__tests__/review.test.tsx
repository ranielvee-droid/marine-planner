/** Adversarial review: a failed dashboard read shows errors with Retry (no endless skeletons). */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { upsertWatchSchedule } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { makeTestDb, renderWithProviders, seedAssignment, seedPerson } from '@/test/utils'

import DashboardScreen from '../DashboardScreen'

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
    // No card may stay a placeholder; the exam study card reads its questions on its own, a moment later.
    await waitFor(() => expect(document.querySelector('[data-testid="dashboard"] [aria-hidden="true"].skeleton-pulse')).toBeNull())
    await db.run('ALTER TABLE ship_assignment_hidden RENAME TO ship_assignment')
    const contract = await seedAssignment(db, { personId: person.id })
    await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: '4-8' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]!)
    expect(await screen.findByTestId('home-contract-days')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('home-today-error')).toBeNull())
    expect(screen.getByTestId('home-watches')).toBeInTheDocument()
  })
})
