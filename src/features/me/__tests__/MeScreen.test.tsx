import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getFirstPerson, updateAssignment } from '@/data/repositories'
import { makeTestDb, renderWithProviders, seedAssignment, seedShip } from '@/test/utils'

import MeScreen from '../MeScreen'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('MeScreen', () => {
  it('lists sea service with computed durations and a total', async () => {
    const first = await seedAssignment(db, { signOnDate: '2025-01-01', contractMonths: 6 })
    await updateAssignment(db, first.id, { signOffDate: '2025-01-31', isCurrent: false })
    const ship = await seedShip(db, { name: 'MV Second Sample' })
    await seedAssignment(db, { personId: first.personId, shipId: ship.id, signOnDate: '2025-03-01', contractMonths: 1 })
    await updateAssignment(db, (await db.query<{ id: string }>('SELECT id FROM ship_assignment WHERE ship_id = ?', [ship.id]))[0]!.id, {
      signOffDate: '2025-03-10',
      isCurrent: false,
    })
    await renderWithProviders(<MeScreen autosaveDelay={0} />, { db, route: '/me' })
    expect(await screen.findByTestId('me-service-total')).toHaveTextContent('41')
    expect(screen.getByText('1 mo 0 d')).toBeInTheDocument()
    expect(screen.getByText('0 mo 10 d')).toBeInTheDocument()
    expect(screen.getByText('MV Second Sample')).toBeInTheDocument()
  })

  it('autosaves the full name and links to Security settings', async () => {
    await seedAssignment(db)
    const { router } = await renderWithProviders(<MeScreen autosaveDelay={0} />, { db, route: '/me' })
    const name = await screen.findByTestId('me-field-name')
    fireEvent.change(name, { target: { value: 'Another Sample' } })
    fireEvent.blur(name)
    await waitFor(async () => expect((await getFirstPerson(db))?.fullName).toBe('Another Sample'))
    fireEvent.click(screen.getByRole('button', { name: /Security/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/security'))
  })

  it('shows the designed coming-later card and an empty sea-service state', async () => {
    await db.run("INSERT INTO person (id, full_name, rank, created_at, updated_at) VALUES ('p1', '', '', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')")
    await renderWithProviders(<MeScreen autosaveDelay={0} />, { db, route: '/me' })
    expect(await screen.findByText('Coming in an app update')).toBeInTheDocument()
    expect(screen.getByText('No sea service yet')).toBeInTheDocument()
  })

  it('has no clear button on saved fields, and Enter moves on, then closes the keyboard', async () => {
    await seedAssignment(db)
    await renderWithProviders(<MeScreen autosaveDelay={0} />, { db, route: '/me' })
    const name = await screen.findByTestId('me-field-name')
    const rank = screen.getByTestId('me-field-rank')
    expect(screen.queryByRole('button', { name: /clear/i })).toBeNull()
    expect(name).toHaveAttribute('enterkeyhint', 'next')
    expect(rank).toHaveAttribute('enterkeyhint', 'done')
    name.focus()
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(rank).toHaveFocus()
    fireEvent.keyDown(rank, { key: 'Enter' })
    expect(rank).not.toHaveFocus()
  })

  it('marks the current contract with a neutral badge, not the OK status', async () => {
    await seedAssignment(db)
    await renderWithProviders(<MeScreen autosaveDelay={0} />, { db, route: '/me' })
    expect(await screen.findByTestId('current-badge')).toHaveTextContent('Current')
    expect(document.querySelector('[data-status="ok"]')).toBeNull()
  })
})
