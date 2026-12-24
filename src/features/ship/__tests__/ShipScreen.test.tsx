import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getAssignment, getShip } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { makeTestDb, pickDate, renderWithProviders, seedAssignment } from '@/test/utils'

import ShipScreen from '../ShipScreen'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  await db.close()
})

async function show() {
  const result = await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
  await screen.findByTestId('ship-particulars')
  return result
}

describe('ShipScreen', () => {
  it('shows a designed empty state with "Add your ship" when there is no ship', async () => {
    await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
    expect(await screen.findByTestId('ship-empty')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add your ship' })).toBeInTheDocument()
  })

  it('autosaves a valid field and confirms it beside the label', async () => {
    const contract = await seedAssignment(db)
    await show()
    const flag = screen.getByTestId('ship-field-flag')
    fireEvent.change(flag, { target: { value: 'Sample Flag' } })
    fireEvent.blur(flag)
    await waitFor(async () => expect((await getShip(db, contract.shipId))?.flag).toBe('Sample Flag'))
    expect(await screen.findAllByText('Saved')).not.toHaveLength(0)
  })

  it('never writes an invalid IMO and explains the rule after blur', async () => {
    const contract = await seedAssignment(db)
    await show()
    const imo = screen.getByTestId('ship-field-imo')
    fireEvent.change(imo, { target: { value: '9074728' } })
    fireEvent.blur(imo)
    expect(await screen.findByText(/matching check digit/)).toBeInTheDocument()
    expect(imo).toHaveAttribute('aria-invalid', 'true')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect((await getShip(db, contract.shipId))?.imo).toBe('9074729')
  })

  it('re-derives the planned sign-off when the contract length changes', async () => {
    const contract = await seedAssignment(db)
    await show()
    const months = screen.getByTestId('ship-field-months')
    fireEvent.change(months, { target: { value: '9' } })
    fireEvent.blur(months)
    await waitFor(async () => expect((await getAssignment(db, contract.id))?.plannedSignOffDate).toBe('2027-07-01'))
    await waitFor(() => expect(screen.getByTestId('ship-field-planned')).toHaveTextContent(/01\s+Jul\s+2027/))
  })

  it('signs off through the confirmation dialog and offers to add a new ship', async () => {
    const contract = await seedAssignment(db)
    await show()
    fireEvent.click(screen.getByTestId('ship-sign-off'))
    await screen.findByTestId('ship-sign-off-date')
    await pickDate('ship-sign-off-date', '2027-03-15')
    fireEvent.click(screen.getByTestId('ship-sign-off-confirm'))
    await waitFor(async () => expect((await getAssignment(db, contract.id))?.isCurrent).toBe(false))
    expect((await getAssignment(db, contract.id))?.signOffDate).toBe('2027-03-15')
    await waitFor(() => expect(useToastStore.getState().toasts[0]?.action?.label).toBe('Add new ship'))
  })

  it('refuses a sign-off date before the sign-on date', async () => {
    const contract = await seedAssignment(db)
    await show()
    fireEvent.click(screen.getByTestId('ship-sign-off'))
    await screen.findByTestId('ship-sign-off-date')
    await pickDate('ship-sign-off-date', '2026-09-01', { expectError: true })
    expect(await screen.findByText(/^Choose 01\s+Oct\s+2026 or later\.$/)).toBeInTheDocument()
    expect((await getAssignment(db, contract.id))?.isCurrent).toBe(true)
  })
})

describe('contract dates', () => {
  it('shows dates as people say them and saves a picked sign-on date, which re-derives the planned sign-off', async () => {
    const contract = await seedAssignment(db)
    await show()
    const signOn = screen.getByTestId('ship-field-signOn')
    expect(signOn).toHaveTextContent(/01\s+Oct\s+2026/)
    await pickDate('ship-field-signOn', '15 Oct 2026')
    await waitFor(async () => expect((await getAssignment(db, contract.id))?.signOnDate).toBe('2026-10-15'))
    await waitFor(() => expect(signOn).toHaveTextContent('Saved'))
    const planned = (await getAssignment(db, contract.id))?.plannedSignOffDate
    expect(planned).toBe('2027-04-15')
    await waitFor(() => expect(screen.getByTestId('ship-field-planned')).toHaveTextContent(/15\s+Apr\s+2027/))
  })

  it('refuses to sign off today when the contract starts later', async () => {
    const contract = await seedAssignment(db, { signOnDate: '2099-01-01' })
    await show()
    fireEvent.click(screen.getByTestId('ship-sign-off'))
    fireEvent.click(await screen.findByTestId('ship-sign-off-confirm'))
    expect(await screen.findByText(/can't be before the sign-on date/)).toBeInTheDocument()
    expect((await getAssignment(db, contract.id))?.isCurrent).toBe(true)
  })

  it('keeps the chosen date on screen and offers Retry when it cannot be saved', async () => {
    const contract = await seedAssignment(db)
    await show()
    await db.run('ALTER TABLE ship_assignment RENAME TO ship_assignment_hidden')
    await pickDate('ship-field-signOn', '20 Oct 2026')
    const field = screen.getByTestId('ship-field-signOn')
    const retry = await within(field).findByRole('button', { name: /retry/i })
    expect(field).toHaveTextContent(/20\s+Oct\s+2026/)
    await db.run('ALTER TABLE ship_assignment_hidden RENAME TO ship_assignment')
    fireEvent.click(retry)
    await waitFor(async () => expect((await getAssignment(db, contract.id))?.signOnDate).toBe('2026-10-20'))
  })
})

describe('Ship screen contents', () => {
  it('shows the particulars, the contract and earlier contracts, and no ship register', async () => {
    await seedAssignment(db)
    await show()
    expect(screen.getByTestId('ship-particulars')).toBeInTheDocument()
    expect(screen.getByTestId('ship-assignment')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Earlier contracts on this ship' })).toBeInTheDocument()
    expect(screen.queryByTestId('ship-sections')).toBeNull()
    for (const link of document.querySelectorAll('a[href]')) {
      expect(link.getAttribute('href')).not.toMatch(/^\/ship\/(equipment|checklists|certificates|defects|reports)/)
    }
  })

  it('shows the particulars of a ship without a current contract', async () => {
    const contract = await seedAssignment(db, { isCurrent: false, signOffDate: '2026-11-01' })
    await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: `/ship/${contract.shipId}` })
    await screen.findByTestId('ship-particulars')
    expect(screen.queryByTestId('ship-assignment')).toBeNull()
    expect(screen.getByTestId('ship-earlier')).toBeInTheDocument()
  })
})
