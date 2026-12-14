import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createLsaItem, listLsaDues, listLsaItemsWithDues, listServiceLog } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { addMonthsYmd } from '@/domain/ymd'
import { todayYmd } from '@/lib/dates'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import EquipmentScreen from '../equipment/EquipmentScreen'

let db: SqlJsDatabase
let shipId: string
const today = todayYmd(0)
const monthsAgo = (m: number): string => addMonthsYmd(today, -m) as string
const monthsAhead = (m: number): string => addMonthsYmd(today, m) as string

const routes = [
  { path: '/ship/equipment', element: <EquipmentScreen autosaveDelay={0} /> },
  { path: '/ship/equipment/new', element: <EquipmentScreen autosaveDelay={0} /> },
  { path: '/ship/equipment/:itemId', element: <EquipmentScreen autosaveDelay={0} /> },
]

beforeEach(async () => {
  db = await makeTestDb()
  useToastStore.setState({ toasts: [] })
  shipId = (await seedAssignment(db)).shipId
})
afterEach(async () => {
  cleanup()
  await db.close()
})

async function seedRegister() {
  const raft = await createLsaItem(db, { shipId, typeKey: 'liferaft', location: 'Boat deck, port' }, { dues: [{ kind: 'service', intervalMonths: 12, lastDoneDate: monthsAgo(13) }] })
  const flares = await createLsaItem(db, { shipId, typeKey: 'hand_flare', location: 'Lifeboat, port', quantity: 6 }, { dues: [{ kind: 'expiry', mode: 'expiry', expiryDate: monthsAhead(24) }] })
  const jackets = await createLsaItem(db, { shipId, typeKey: 'lifejacket', location: 'Bridge', quantity: 24 })
  return { raft, flares, jackets }
}

describe('EquipmentScreen', () => {
  it('shows a designed empty state with an Add action when the register is empty', async () => {
    const { router } = await renderWithProviders(<div />, { db, route: '/ship/equipment', routes })
    expect(await screen.findByTestId('equipment-empty')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('equipment-add-first'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ship/equipment/new'))
  })

  it('says when there is no current ship, with the way to fix it', async () => {
    const empty = await makeTestDb()
    await renderWithProviders(<div />, { db: empty, route: '/ship/equipment', routes })
    expect(await screen.findByTestId('equipment-no-ship')).toHaveTextContent('No current ship')
    expect(screen.getByRole('button', { name: 'Open Ship' })).toBeInTheDocument()
    await empty.close()
  })

  it('lists "Needs attention" first and filters to overdue through the URL', async () => {
    await seedRegister()
    const { router } = await renderWithProviders(<div />, { db, route: '/ship/equipment', routes })
    const groups = await screen.findByTestId('equipment-groups')
    expect(groups.querySelector('section')).toHaveAttribute('data-testid', 'equipment-group-attention')
    expect(within(screen.getByTestId('equipment-group-attention')).getAllByTestId('equipment-row')).toHaveLength(1)
    fireEvent.click(within(screen.getByTestId('equipment-status-filter')).getByRole('button', { name: /Overdue/ }))
    await waitFor(() => expect(router.state.location.search).toContain('status=overdue'))
    expect(screen.getAllByTestId('equipment-row')).toHaveLength(1)
    expect(screen.getByTestId('equipment-row')).toHaveAttribute('data-status', 'overdue')
  })

  it('marks a service done in one tap: dated today, the next due moves and the history keeps it', async () => {
    const { raft } = await seedRegister()
    await renderWithProviders(<div />, { db, route: `/ship/equipment/${raft.item.id}`, routes })
    const row = (await screen.findAllByTestId('due-row'))[0] as HTMLElement
    expect(row).toHaveAttribute('data-status', 'overdue')
    fireEvent.click(within(row).getByTestId('due-mark-done'))
    await waitFor(async () => expect((await listLsaDues(db, raft.item.id))[0]?.lastDoneDate).toBe(today))
    await waitFor(() => expect(screen.getAllByTestId('due-row')[0]).toHaveAttribute('data-next', monthsAhead(12)))
    expect(screen.getAllByTestId('due-row')[0]).toHaveAttribute('data-status', 'ok')
    expect((await listServiceLog(db, { itemId: raft.item.id }))[0]).toMatchObject({ doneDate: today, kind: 'service' })
    expect(await screen.findByTestId('history-row')).toBeInTheDocument()
  })

  it('asks for the new expiry date when a fixed-date item is replaced', async () => {
    const { flares } = await seedRegister()
    await renderWithProviders(<div />, { db, route: `/ship/equipment/${flares.item.id}`, routes })
    fireEvent.click(within((await screen.findAllByTestId('due-row'))[0] as HTMLElement).getByTestId('due-mark-done'))
    fireEvent.click(await screen.findByTestId('replace-save'))
    expect(await screen.findByText('Enter the new expiry date.')).toBeInTheDocument()
  })

  it('adds equipment from a preset with its tracked dates filled in', async () => {
    const { router } = await renderWithProviders(<div />, { db, route: '/ship/equipment/new', routes })
    fireEvent.click(within(await screen.findByTestId('type-epirb')).getByRole('button'))
    expect(await screen.findByTestId('create-due-battery_expiry')).toBeInTheDocument()
    expect(screen.getByTestId('create-due-annual_test')).toBeInTheDocument()
    expect(screen.getByTestId('ship-verify-note')).toHaveTextContent("Verify against your ship's PMS, flag and manufacturer.")
    fireEvent.click(screen.getByTestId('create-submit'))
    expect(await screen.findByText('Enter where it is kept.')).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('create-location'), { target: { value: 'Bridge wing, port' } })
    fireEvent.change(screen.getByTestId('create-serial'), { target: { value: 'EP-1' } })
    fireEvent.click(screen.getByTestId('create-submit'))
    await waitFor(async () => expect(await listLsaItemsWithDues(db, shipId)).toHaveLength(1))
    const [created] = await listLsaItemsWithDues(db, shipId)
    expect(created?.item).toMatchObject({ typeKey: 'epirb', location: 'Bridge wing, port', serialNumber: 'EP-1' })
    expect(created?.dues.map((d) => d.kind)).toEqual(['battery_expiry', 'hru_expiry', 'annual_test', 'shore_maintenance'])
    await waitFor(() => expect(router.state.location.pathname).toBe(`/ship/equipment/${created?.item.id}`))
  })

  it('takes an item out of service with a neutral flag and autosaves a field', async () => {
    const { raft } = await seedRegister()
    await renderWithProviders(<div />, { db, route: `/ship/equipment/${raft.item.id}`, routes })
    fireEvent.click(within(await screen.findByTestId('equipment-override')).getByRole('radio', { name: 'Landed for service' }))
    await waitFor(async () => expect((await listLsaItemsWithDues(db, shipId)).find((x) => x.item.id === raft.item.id)?.item.statusOverride).toBe('landed_for_service'))
    expect(await screen.findAllByTestId('equipment-flag')).not.toHaveLength(0)
    const serial = screen.getByTestId('equipment-field-serial')
    fireEvent.change(serial, { target: { value: 'LR-77' } })
    fireEvent.blur(serial)
    await waitFor(async () => expect((await listLsaItemsWithDues(db, shipId)).find((x) => x.item.id === raft.item.id)?.item.serialNumber).toBe('LR-77'))
  })

  it('deletes through the confirm dialog', async () => {
    const { raft } = await seedRegister()
    const { router } = await renderWithProviders(<div />, { db, route: `/ship/equipment/${raft.item.id}`, routes })
    fireEvent.click(await screen.findByTestId('equipment-delete'))
    fireEvent.click(await screen.findByTestId('equipment-delete-confirm'))
    await waitFor(async () => expect((await listLsaItemsWithDues(db, shipId)).some((x) => x.item.id === raft.item.id)).toBe(false))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ship/equipment'))
  })
})
