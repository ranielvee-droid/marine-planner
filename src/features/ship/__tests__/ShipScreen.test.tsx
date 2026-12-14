import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getAssignment, getShip } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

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
    await waitFor(() => expect(screen.getByTestId('ship-field-planned')).toHaveValue('2027-07-01'))
  })

  it('signs off through the confirmation dialog and offers to add a new ship', async () => {
    const contract = await seedAssignment(db)
    await show()
    fireEvent.click(screen.getByTestId('ship-sign-off'))
    const date = await screen.findByTestId('ship-sign-off-date')
    fireEvent.change(date, { target: { value: '2027-03-15' } })
    fireEvent.click(screen.getByTestId('ship-sign-off-confirm'))
    await waitFor(async () => expect((await getAssignment(db, contract.id))?.isCurrent).toBe(false))
    expect((await getAssignment(db, contract.id))?.signOffDate).toBe('2027-03-15')
    await waitFor(() => expect(useToastStore.getState().toasts[0]?.action?.label).toBe('Add new ship'))
  })

  it('refuses a sign-off date before the sign-on date', async () => {
    const contract = await seedAssignment(db)
    await show()
    fireEvent.click(screen.getByTestId('ship-sign-off'))
    fireEvent.change(await screen.findByTestId('ship-sign-off-date'), { target: { value: '2026-09-01' } })
    fireEvent.click(screen.getByTestId('ship-sign-off-confirm'))
    expect(await screen.findByText(/can't be before the sign-on date/)).toBeInTheDocument()
    expect((await getAssignment(db, contract.id))?.isCurrent).toBe(true)
  })
})

describe('Ship hub sections', () => {
  it('lists the register sections of the current ship, what is due first and Reports last', async () => {
    const { createLsaItem, createDefect } = await import('@/data/repositories')
    const { todayYmd } = await import('@/lib/dates')
    const { addMonthsYmd } = await import('@/domain/ymd')
    const contract = await seedAssignment(db)
    const today = todayYmd(0)
    await createLsaItem(db, { shipId: contract.shipId, typeKey: 'liferaft', location: 'Boat deck' }, { dues: [{ kind: 'service', intervalMonths: 12, lastDoneDate: addMonthsYmd(today, -13) }] })
    await createDefect(db, { shipId: contract.shipId, openedDate: today, description: 'Painter worn.' })
    const { router } = await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: '/ship' })
    const sections = await screen.findByTestId('ship-sections')
    const keys = Array.from(sections.querySelectorAll('[data-testid^="ship-section-"]')).map((n) => n.getAttribute('data-testid'))
    expect(keys[0]).toBe('ship-section-equipment')
    expect(keys.at(-1)).toBe('ship-section-reports')
    expect(new Set(keys)).toEqual(new Set(['ship-section-equipment', 'ship-section-checklists', 'ship-section-certificates', 'ship-section-defects', 'ship-section-reports']))
    expect(screen.getByTestId('ship-section-equipment')).toHaveTextContent('1 expired or overdue')
    expect(screen.getByTestId('ship-section-defects')).toHaveTextContent('1 open defect')
    // The particulars and the contract stay on the hub.
    expect(screen.getByTestId('ship-particulars')).toBeInTheDocument()
    expect(screen.getByTestId('ship-assignment')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('ship-section-defects').querySelector('[role="button"]') as HTMLElement)
    await waitFor(() => expect(router.state.location.pathname).toBe('/ship/defects'))
  })

  it('shows no register sections for a ship without a current contract', async () => {
    const contract = await seedAssignment(db, { isCurrent: false, signOffDate: '2026-11-01' })
    await renderWithProviders(<ShipScreen autosaveDelay={0} />, { db, route: `/ship/${contract.shipId}` })
    await screen.findByTestId('ship-particulars')
    expect(screen.queryByTestId('ship-sections')).toBeNull()
  })
})
