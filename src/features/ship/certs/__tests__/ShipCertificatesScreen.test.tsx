import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MemoryAttachmentStore, setDefaultAttachmentStore } from '@/data/attachments'
import { cancelAlertsRescheduleRequest } from '@/data/platform/alertsRescheduler'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createShipCertificate, getShipCertificate, listShipCertificates } from '@/data/repositories'
import { useOverlayStore, useToastStore } from '@/design/components'
import type { Ship } from '@/domain/types'
import { addMonthsYmd, addDaysYmd } from '@/domain/ymd'
import { todayYmd } from '@/lib/dates'
import { makeTestDb, renderWithProviders, seedAssignment, seedPerson, seedShip } from '@/test/utils'

import { ShipCertificatesSummary } from '..'
import ShipCertificatesScreen from '../ShipCertificatesScreen'

let db: SqlJsDatabase
let ship: Ship
const today = todayYmd(0)

beforeEach(async () => {
  db = await makeTestDb()
  const person = await seedPerson(db)
  ship = await seedShip(db)
  await seedAssignment(db, { personId: person.id, shipId: ship.id })
  setDefaultAttachmentStore(new MemoryAttachmentStore())
  useToastStore.setState({ toasts: [] })
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:sample')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
})
afterEach(async () => {
  cleanup()
  cancelAlertsRescheduleRequest()
  setDefaultAttachmentStore(null)
  useOverlayStore.setState(useOverlayStore.getInitialState())
  vi.restoreAllMocks()
  await db.close()
})

async function show(route: string) {
  const el = <ShipCertificatesScreen autosaveDelay={0} />
  return renderWithProviders(<div>elsewhere</div>, {
    db,
    route,
    routes: [
      { path: '/ship/certificates', element: el },
      { path: '/ship/certificates/new', element: el },
      { path: '/ship/certificates/:id', element: el },
    ],
  })
}

/** Opens a DateField (by its container test id) and types a date in the sheet's typed entry. */
async function pickDate(container: HTMLElement, ymd: string) {
  fireEvent.click(within(container).getAllByRole('button')[0] as HTMLElement)
  const dialogs = await screen.findAllByRole('dialog')
  const dialog = dialogs[dialogs.length - 1] as HTMLElement
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Or type a date' }), { target: { value: ymd } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Set date' }))
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Or type a date' })).toBeNull())
}

describe('ship certificates list', () => {
  it('a new ship shows the empty state with "Add certificate"', async () => {
    await show('/ship/certificates')
    expect(await screen.findByTestId('ship-certs-empty')).toBeTruthy()
    expect(screen.getByTestId('ship-cert-add').textContent).toBe('Add certificate')
  })

  it('puts expiring certificates and open survey windows under "Needs attention", with the window as neutral text', async () => {
    const anniversary = addMonthsYmd(today, 1) as string
    await createShipCertificate(db, { shipId: ship.id, typeKey: 'safety_equipment', number: 'SE-1', issueDate: addMonthsYmd(anniversary, -12) as string, expiryDate: addMonthsYmd(anniversary, 48) as string })
    await createShipCertificate(db, { shipId: ship.id, typeKey: 'ism_smc', number: 'SMC-1', issueDate: '2022-01-01', expiryDate: addDaysYmd(today, 45) as string })
    await createShipCertificate(db, { shipId: ship.id, typeKey: 'mlc', number: 'MLC-1', issueDate: '2025-01-01', expiryDate: addMonthsYmd(today, 30) as string })
    await show('/ship/certificates')
    const attention = await screen.findByTestId('ship-cert-group-attention')
    const rows = within(attention).getAllByTestId('ship-cert-row')
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining('ISM SMC'), expect.stringContaining('Safety Equipment')])
    const window = within(rows[1] as HTMLElement).getByTestId('ship-cert-row-window')
    expect(window.textContent).toMatch(/^Annual survey window open until \d{2}\s\w{3}\s\d{4}$/)
    expect(within(rows[1] as HTMLElement).getByTestId('ship-cert-status').textContent).toContain('Valid')
    expect(within(screen.getByTestId('ship-cert-group-all')).getAllByTestId('ship-cert-row')[0]?.textContent).toContain('MLC')
  })
})

describe('ship certificate detail', () => {
  it('marks the open survey window done', async () => {
    const anniversary = addMonthsYmd(today, 1) as string
    const cert = await createShipCertificate(db, { shipId: ship.id, typeKey: 'safety_equipment', number: 'SE-1', issueDate: addMonthsYmd(anniversary, -12) as string, expiryDate: addMonthsYmd(anniversary, 48) as string })
    await show(`/ship/certificates/${cert.id}`)
    const open = (await screen.findAllByTestId('survey-window')).find((w) => w.getAttribute('data-status') === 'open') as HTMLElement
    expect(open.getAttribute('data-index')).toBe('1')
    expect(screen.getByTestId('survey-verify').textContent).toContain("Verify against your ship's certificate and flag.")
    fireEvent.click(within(open).getByTestId('survey-mark-done'))
    fireEvent.click(await screen.findByTestId('survey-mark-submit'))
    await waitFor(async () => expect((await getShipCertificate(db, cert.id))?.windowOverrides['1']?.doneDate).toBe(today))
    await waitFor(() => expect(screen.getAllByTestId('survey-window')[0]?.getAttribute('data-status')).toBe('done'))
  })

  it('sets the intermediate survey to the 3rd year and saves the number as it is typed', async () => {
    const cert = await createShipCertificate(db, { shipId: ship.id, typeKey: 'iopp', number: 'IOPP-1', issueDate: '2025-06-01', expiryDate: '2030-05-31' })
    await show(`/ship/certificates/${cert.id}`)
    const marker = await screen.findByTestId('survey-intermediate')
    fireEvent.click(within(marker).getByRole('radio', { name: 'Year 3' }))
    await waitFor(async () => expect((await getShipCertificate(db, cert.id))?.intermediateYear).toBe(3))
    fireEvent.change(screen.getByTestId('ship-cert-field-number'), { target: { value: 'IOPP-2' } })
    fireEvent.blur(screen.getByTestId('ship-cert-field-number'))
    await waitFor(async () => expect((await getShipCertificate(db, cert.id))?.number).toBe('IOPP-2'))
  })
})

describe('adding a certificate', () => {
  it('asks for the number and dates, takes the survey arrangement from the preset, and opens the new record', async () => {
    const { router } = await show('/ship/certificates/new')
    await screen.findByTestId('ship-cert-create')
    fireEvent.click(screen.getByTestId('ship-cert-create-submit'))
    expect(await screen.findByText('Enter the certificate number.')).toBeTruthy()
    expect(screen.getByText('Choose a certificate, or choose Custom name.')).toBeTruthy()

    fireEvent.click(within(screen.getByTestId('ship-cert-create-type')).getAllByRole('button')[0] as HTMLElement)
    fireEvent.click(await screen.findByRole('radio', { name: 'Ballast Water Management' }))
    expect(screen.getByRole('radio', { name: 'Annual and intermediate surveys' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.change(screen.getByTestId('ship-cert-create-number'), { target: { value: 'BWM-1' } })
    await pickDate(screen.getByTestId('ship-cert-create-issue'), '2025-06-01')
    await pickDate(screen.getByTestId('ship-cert-create-expiry'), '2030-05-31')
    fireEvent.click(screen.getByTestId('ship-cert-create-submit'))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/ship\/certificates\/[^/]+$/))
    const [saved] = await listShipCertificates(db, ship.id)
    expect(saved).toMatchObject({ typeKey: 'bwm', number: 'BWM-1', surveyMode: 'annual_intermediate', intermediateYear: 2, expiryDate: '2030-05-31' })
    expect(await screen.findByTestId('ship-cert-detail')).toBeTruthy()
  })
})

describe('hub summary', () => {
  it('shows expiring certificates as placards and names each open survey window', async () => {
    const anniversary = addMonthsYmd(today, 1) as string
    await createShipCertificate(db, { shipId: ship.id, typeKey: 'safety_equipment', number: 'SE-1', issueDate: addMonthsYmd(anniversary, -12) as string, expiryDate: addMonthsYmd(anniversary, 48) as string })
    await createShipCertificate(db, { shipId: ship.id, typeKey: 'ism_smc', number: 'SMC-1', issueDate: '2022-01-01', expiryDate: addDaysYmd(today, 45) as string })
    await renderWithProviders(<ShipCertificatesSummary />, { db, route: '/ship' })
    const counts = await screen.findByTestId('ship-certs-summary-counts')
    expect(counts.textContent).toContain('1 expiring soon')
    expect(counts.textContent).toContain('1 valid')
    expect(screen.getByTestId('ship-certs-summary-windows').textContent).toMatch(/^Safety Equipment: Annual survey window open until/)
  })
})
