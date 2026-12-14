import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MemoryAttachmentStore, saveCertificateScan, setDefaultAttachmentStore } from '@/data/attachments'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createCertificate, getCertificate, getRenewalHistory, listCertificateScans, listCertificates } from '@/data/repositories'
import { useOverlayStore, useToastStore } from '@/design/components'
import { addDaysYmd, addMonthsYmd, todayYmd } from '@/domain/ymd'
import type { Person } from '@/domain/types'
import { makeTestDb, renderWithProviders, seedPerson } from '@/test/utils'

import { cancelAlertsReschedule } from '../alerts'
import type * as CaptureModule from '../capture'
import RegisterScreen from '../RegisterScreen'

const PDF_BYTES = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n')
vi.mock('../capture', async (importOriginal) => {
  const actual = await importOriginal<typeof CaptureModule>()
  return { ...actual, captureScan: vi.fn(async () => ({ bytes: PDF_BYTES, fileName: 'sample.pdf', mime: 'application/pdf' })) }
})

let db: SqlJsDatabase
let person: Person
let store: MemoryAttachmentStore
const today = todayYmd(new Date(), 'utc')

beforeEach(async () => {
  db = await makeTestDb()
  person = await seedPerson(db, { fullName: 'Sample Officer' })
  store = new MemoryAttachmentStore()
  setDefaultAttachmentStore(store)
  useToastStore.setState({ toasts: [] })
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:sample')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
})
afterEach(async () => {
  cleanup()
  cancelAlertsReschedule()
  setDefaultAttachmentStore(null)
  useOverlayStore.setState(useOverlayStore.getInitialState())
  await db.close()
})

async function show(route: string) {
  const screenEl = <RegisterScreen autosaveDelay={0} />
  return renderWithProviders(<div>elsewhere</div>, {
    db,
    route,
    routes: [
      { path: '/me/certificates', element: screenEl },
      { path: '/me/certificates/new', element: screenEl },
      { path: '/me/certificates/:certId', element: screenEl },
    ],
  })
}

async function seedRegister() {
  const passport = await createCertificate(db, { personId: person.id, typeKey: 'passport', number: 'P0000000A', issuingAuthority: 'Example Foreign Affairs Office', issueDate: addMonthsYmd(today, -100) ?? today, expiryDate: addMonthsYmd(today, 8) ?? today })
  const aff = await createCertificate(db, { personId: person.id, typeKey: 'aff', number: 'AFF-0000000', issueDate: addDaysYmd(today, -1800) ?? today, expiryDate: addDaysYmd(today, -12) ?? today, workflow: 'in_renewal' })
  const medical = await createCertificate(db, { personId: person.id, typeKey: 'medical', number: 'MED-0000000', issueDate: addDaysYmd(today, -345) ?? today, expiryDate: addDaysYmd(today, 20) ?? today, notes: 'Sample clinic' })
  return { passport, aff, medical }
}

function rowTitles(): string[] {
  return screen.queryAllByTestId('cert-row').map((row) => row.querySelector('.text-body-lg')?.textContent ?? '')
}

/** Opens a DateField (by its container test id) and types a date in the sheet's typed entry. */
async function pickDate(testId: string, ymd: string) {
  fireEvent.click(within(screen.getByTestId(testId)).getByRole('button'))
  const dialogs = await screen.findAllByRole('dialog')
  const dialog = dialogs[dialogs.length - 1] as HTMLElement
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Or type a date' }), { target: { value: ymd } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Set date' }))
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Or type a date' })).toBeNull())
}

describe('Register list', () => {
  it('a new user sees what the register is for and "Add your first document", which opens the create step', async () => {
    const { router } = await show('/me/certificates')
    expect(await screen.findByTestId('cert-empty')).toHaveTextContent('No documents yet')
    fireEvent.click(screen.getByRole('button', { name: 'Add your first document' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/me/certificates/new'))
    expect(await screen.findByTestId('cert-create')).toBeInTheDocument()
  })

  it('puts "Needs attention" first, then the rest by category; each row has its date line, the masked number and the status as icon + word', async () => {
    await seedRegister()
    await show('/me/certificates')
    await screen.findAllByTestId('cert-row')
    expect(within(screen.getByTestId('cert-group-attention')).getByRole('heading')).toHaveTextContent('Needs attention2')
    expect(rowTitles()).toEqual(['Advanced fire fighting (AFF)', 'Medical certificate (PEME)', 'Passport'])
    expect(within(screen.getByTestId('cert-group-identity')).getAllByTestId('cert-row')).toHaveLength(1)

    const passportRow = screen.getAllByTestId('cert-row')[2] as HTMLElement
    expect(within(passportRow).getByTestId('cert-row-expiry')).toHaveTextContent(/^Expires \d{2} [A-Z][a-z]{2} \d{4}$/)
    expect(within(passportRow).getByTestId('cert-row-expiry').querySelector('.numerals')).not.toBeNull()
    const number = within(passportRow).getByTestId('cert-row-number')
    expect(number).toHaveTextContent('No. •••• 000A')
    // The dots are hidden from screen readers, which hear "Number ending 000A".
    expect(number.querySelector('[aria-hidden="true"]')).toHaveTextContent('•••• 000A')
    expect(within(number).getByText('Number ending 000A')).toHaveClass('visually-hidden')
    expect(passportRow).not.toHaveTextContent('P0000000A')

    const affRow = screen.getAllByTestId('cert-row')[0] as HTMLElement
    expect(within(affRow).getByTestId('cert-row-expiry')).toHaveTextContent(/^Expiry date /)
    const chip = within(affRow).getByTestId('cert-status')
    expect(chip).toHaveTextContent('Expired')
    expect(within(chip).getByTestId('status-icon')).toBeInTheDocument()
    expect(within(affRow).getByTestId('cert-workflow-tag')).toHaveTextContent('In renewal')
  })

  it('"Expiry date" order (from the Filter sheet, kept in the URL) lists everything flat by date', async () => {
    await seedRegister()
    const { router } = await show('/me/certificates')
    await screen.findAllByTestId('cert-row')
    fireEvent.click(screen.getByTestId('cert-filter-open'))
    const sheet = await screen.findByTestId('cert-filter-sheet')
    fireEvent.click(within(within(sheet).getByTestId('cert-sort')).getByRole('radio', { name: 'Expiry date' }))
    await waitFor(() => expect(router.state.location.search).toContain('sort=expiry'))
    expect(screen.queryByTestId('cert-group-attention')).toBeNull()
    expect(screen.getByTestId('cert-group-all')).toBeInTheDocument()
    expect(rowTitles()).toEqual(['Advanced fire fighting (AFF)', 'Medical certificate (PEME)', 'Passport'])
    // The Filter pill counts the choice made in the sheet.
    expect(screen.getByTestId('cert-filter-open')).toHaveAccessibleName('Filter, 1 choice on')
  })

  it('keeps in renewal and the category in the Filter sheet, read from and written to the URL', async () => {
    await seedRegister()
    const { router } = await show('/me/certificates?status=in_renewal')
    await screen.findAllByTestId('cert-row')
    expect(rowTitles()).toEqual(['Advanced fire fighting (AFF)'])
    // One row of health pills only; the workflow filter is a sheet choice.
    expect(within(screen.getByTestId('cert-status-filter')).queryByRole('button', { name: /In renewal/ })).toBeNull()
    fireEvent.click(screen.getByTestId('cert-filter-open'))
    const sheet = await screen.findByTestId('cert-filter-sheet')
    expect(within(within(sheet).getByTestId('cert-workflow-filter')).getByRole('button', { name: /In renewal/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(within(sheet).getByTestId('cert-workflow-filter')).getByRole('button', { name: /In renewal/ }))
    fireEvent.click(within(within(sheet).getByTestId('cert-category-filter')).getByRole('radio', { name: /Identity and travel/ }))
    await waitFor(() => expect(router.state.location.search).toBe('?category=identity'))
    expect(rowTitles()).toEqual(['Passport'])
    expect(screen.getByTestId('cert-filter-done')).toHaveTextContent('Show 1 document')
  })

  it('filters by status and searches type, number, authority and notes; a no-match state clears the filters', async () => {
    await seedRegister()
    const { router } = await show('/me/certificates')
    await screen.findAllByTestId('cert-row')

    const statusGroup = screen.getByTestId('cert-status-filter')
    fireEvent.click(within(statusGroup).getByRole('button', { name: /Expiring soon/ }))
    await waitFor(() => expect(rowTitles()).toEqual(['Medical certificate (PEME)']))
    expect(router.state.location.search).toContain('status=expiring_soon')
    fireEvent.click(within(statusGroup).getByRole('button', { name: /Expiring soon/ }))
    await waitFor(() => expect(rowTitles()).toHaveLength(3))

    const search = screen.getByRole('searchbox', { name: 'Search documents' })
    fireEvent.change(search, { target: { value: 'foreign affairs' } })
    await waitFor(() => expect(rowTitles()).toEqual(['Passport']))
    fireEvent.change(search, { target: { value: 'clinic' } })
    await waitFor(() => expect(rowTitles()).toEqual(['Medical certificate (PEME)']))
    fireEvent.change(search, { target: { value: 'AFF-0000000' } })
    await waitFor(() => expect(rowTitles()).toEqual(['Advanced fire fighting (AFF)']))

    fireEvent.change(search, { target: { value: 'nothing like this' } })
    expect(await screen.findByTestId('cert-no-match')).toHaveTextContent('No documents match')
    fireEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }))
    await waitFor(() => expect(rowTitles()).toHaveLength(3))
  })
})

describe('Create step', () => {
  it('names every missing field, then creates the record and opens it', async () => {
    const { router } = await show('/me/certificates/new')
    await screen.findByTestId('cert-create')
    fireEvent.click(screen.getByRole('button', { name: 'Create document' }))
    expect(await screen.findByText('Choose a document type, or enter your own.')).toBeInTheDocument()
    expect(screen.getByText('Enter the document number.')).toBeInTheDocument()
    expect(screen.getByText('Enter the date of issue.')).toBeInTheDocument()
    expect(screen.getByText('Enter the expiry date, or tick "No expiry".')).toBeInTheDocument()
    expect(await listCertificates(db, person.id)).toHaveLength(0)

    fireEvent.click(screen.getByTestId('cert-create-type'))
    fireEvent.click(await screen.findByTestId('type-passport'))
    fireEvent.change(screen.getByTestId('cert-create-number'), { target: { value: 'P0000000A' } })
    await pickDate('cert-create-issue', '2026-06-13')
    expect(screen.queryByText('Enter the date of issue.')).toBeNull()
    await pickDate('cert-create-expiry', '2036-06-12')
    fireEvent.click(screen.getByRole('button', { name: 'Create document' }))
    await waitFor(async () => expect(await listCertificates(db, person.id)).toHaveLength(1))
    const [created] = await listCertificates(db, person.id)
    expect(created).toMatchObject({ typeKey: 'passport', number: 'P0000000A', issueDate: '2026-06-13', expiryDate: '2036-06-12', category: 'identity' })
    await waitFor(() => expect(router.state.location.pathname).toBe(`/me/certificates/${created?.id}`))
    expect(await screen.findByTestId('cert-detail-title')).toHaveTextContent('Passport')
  })

  it('"Add a scan first" holds the scan in memory and saves it on the new record', async () => {
    const { router } = await show('/me/certificates/new')
    await screen.findByTestId('cert-create')
    fireEvent.click(within(screen.getByTestId('cert-create-scan-first')).getByRole('button', { name: 'Add a scan first' }))
    fireEvent.click(await screen.findByTestId('scan-source-image'))
    await waitFor(() => expect(screen.getByTestId('cert-scan-front')).toHaveAttribute('data-filled', 'true'))
    expect(store.files.size).toBe(0)

    fireEvent.click(screen.getByTestId('cert-create-type'))
    fireEvent.click(await screen.findByTestId('type-passport'))
    fireEvent.change(screen.getByTestId('cert-create-number'), { target: { value: 'P0000000A' } })
    await pickDate('cert-create-issue', '2026-06-13')
    await pickDate('cert-create-expiry', '2036-06-12')
    fireEvent.click(screen.getByRole('button', { name: 'Create document' }))
    await waitFor(async () => expect(await listCertificates(db, person.id)).toHaveLength(1))
    const [created] = await listCertificates(db, person.id)
    await waitFor(async () => expect((await listCertificateScans(db, created?.id as string)).map((a) => a.kind)).toEqual(['front']))
    expect(store.files.size).toBe(1)
    await waitFor(() => expect(router.state.location.pathname).toBe(`/me/certificates/${created?.id}`))
  })

  it('accepts your own type label with a category and "No expiry"', async () => {
    await show('/me/certificates/new')
    fireEvent.click(await screen.findByTestId('cert-create-type'))
    fireEvent.change(await screen.findByTestId('type-custom'), { target: { value: 'Sample endorsement' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Competency' }))
    fireEvent.click(screen.getByTestId('type-custom-use'))
    fireEvent.change(screen.getByTestId('cert-create-number'), { target: { value: 'END-1' } })
    await pickDate('cert-create-issue', '2026-01-10')
    // The visible "No expiry" checkbox under the field (the same flag as the switch in the date sheet).
    fireEvent.click(screen.getByRole('checkbox', { name: 'No expiry' }))
    expect(within(screen.getByTestId('cert-create-expiry')).getByRole('button')).toHaveTextContent('No expiry')
    fireEvent.click(screen.getByRole('button', { name: 'Create document' }))
    await waitFor(async () => expect(await listCertificates(db, person.id)).toHaveLength(1))
    expect((await listCertificates(db, person.id))[0]).toMatchObject({ typeKey: null, customType: 'Sample endorsement', category: 'competency', noExpiry: true, expiryDate: null })
  })
})

describe('Detail', () => {
  it('explains the status, autosaves a field and sets the workflow flag', async () => {
    const { medical } = await seedRegister()
    await show(`/me/certificates/${medical.id}`)
    expect(await screen.findByTestId('cert-status-explain')).toHaveTextContent('Expires in 20 days, within your 1-month alert.')
    const authority = screen.getByTestId('cert-field-authority')
    fireEvent.change(authority, { target: { value: 'Example Medical Clinic' } })
    fireEvent.blur(authority)
    await waitFor(async () => expect((await getCertificate(db, medical.id))?.issuingAuthority).toBe('Example Medical Clinic'))

    fireEvent.click(within(screen.getByTestId('cert-workflow-pills')).getByRole('radio', { name: /In renewal/ }))
    await waitFor(async () => expect((await getCertificate(db, medical.id))?.workflow).toBe('in_renewal'))
    expect(await screen.findByTestId('cert-workflow-tag')).toHaveTextContent('In renewal')
  })

  it('never clears the required number: an empty value shows the rule and keeps the stored one', async () => {
    const { passport } = await seedRegister()
    await show(`/me/certificates/${passport.id}`)
    const number = await screen.findByTestId('cert-field-number')
    fireEvent.change(number, { target: { value: '  ' } })
    fireEvent.blur(number)
    expect(await screen.findByText('Enter the document number.')).toBeInTheDocument()
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect((await getCertificate(db, passport.id))?.number).toBe('P0000000A')
  })

  it('renews: the new version opens pre-filled, the old one is under Renewal history and opens read-only', async () => {
    const { passport } = await seedRegister()
    const { router } = await show(`/me/certificates/${passport.id}`)
    fireEvent.click(await screen.findByTestId('cert-renew'))
    const sheet = await screen.findByTestId('renew-sheet')
    expect(within(sheet).getByTestId('renew-number')).toHaveValue('P0000000A')
    fireEvent.change(within(sheet).getByTestId('renew-number'), { target: { value: 'P0000001B' } })
    fireEvent.click(screen.getByTestId('renew-submit'))
    expect(await screen.findByText('Enter the date of issue.')).toBeInTheDocument()
    await pickDate('renew-issue', '2026-12-01')
    await pickDate('renew-expiry', '2036-11-30')
    fireEvent.click(screen.getByTestId('renew-submit'))

    await waitFor(async () => expect((await getCertificate(db, passport.id))?.supersededById).not.toBeNull())
    const newId = (await getCertificate(db, passport.id))?.supersededById as string
    await waitFor(() => expect(router.state.location.pathname).toBe(`/me/certificates/${newId}`))
    expect(await getCertificate(db, newId)).toMatchObject({ number: 'P0000001B', issuingAuthority: 'Example Foreign Affairs Office', issueDate: '2026-12-01', expiryDate: '2036-11-30' })
    expect((await getRenewalHistory(db, newId)).map((c) => c.id)).toEqual([passport.id])

    const historyRow = await screen.findByTestId('cert-history-row')
    expect(historyRow).toHaveTextContent('P0000000A')
    fireEvent.click(within(historyRow).getByRole('button'))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/me/certificates/${passport.id}`))
    const detail = await screen.findByTestId('cert-detail')
    await waitFor(() => expect(screen.getByTestId('cert-detail')).toHaveAttribute('data-readonly', 'true'))
    expect(detail).toBeTruthy()
    expect(screen.queryByTestId('cert-field-number')).toBeNull()
    expect(screen.getByText('Older version')).toBeInTheDocument()
  })

  it('deletes after a confirmation that names the type, together with its scans', async () => {
    const { passport } = await seedRegister()
    await saveCertificateScan(db, store, { certificateId: passport.id, kind: 'front', bytes: new Uint8Array([1, 2, 3]), fileName: 'front.jpg', mime: 'image/jpeg' })
    expect(store.files.size).toBe(1)
    const { router } = await show(`/me/certificates/${passport.id}`)
    await screen.findByTestId('cert-detail')
    await waitFor(() => expect(screen.getByTestId('cert-scan-front')).toHaveAttribute('data-filled', 'true'))
    fireEvent.click(screen.getByTestId('cert-delete'))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Delete Passport?')
    expect(dialog).toHaveTextContent('its 1 scan')
    // The confirm repeats the verb of the button that was tapped.
    expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['Cancel', 'Delete document'])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete document' }))
    await waitFor(async () => expect(await getCertificate(db, passport.id)).toBeNull())
    expect(await listCertificateScans(db, passport.id)).toHaveLength(0)
    expect(store.files.size).toBe(0)
    await waitFor(() => expect(router.state.location.pathname).toBe('/me/certificates'))
    await waitFor(() => expect(useToastStore.getState().toasts.some((toast) => toast.message === 'Passport deleted')).toBe(true))
  })

  it('puts Renew beside the placard when the document needs it, and under Renewal history when it does not', async () => {
    const { aff, passport } = await seedRegister()
    await show(`/me/certificates/${aff.id}`)
    const status = await screen.findByTestId('cert-status-card')
    expect(within(status).getByTestId('cert-renew')).toHaveTextContent('Renew')
    cleanup()
    await show(`/me/certificates/${passport.id}`)
    await screen.findByTestId('cert-status-card')
    expect(within(screen.getByTestId('cert-status-card')).queryByTestId('cert-renew')).toBeNull()
    expect(within(screen.getByTestId('cert-history')).getByTestId('cert-renew')).toBeInTheDocument()
    // Change type lives in the Details card; the heading is where focus lands when a row opens.
    expect(screen.getByTestId('cert-type-row')).toContainElement(screen.getByTestId('cert-change-type'))
    expect(screen.getByTestId('cert-detail-title')).toHaveAttribute('data-detail-heading')
  })

  it('names what a delete does: the current document with history, then an older version', async () => {
    const { passport } = await seedRegister()
    const { router } = await show(`/me/certificates/${passport.id}`)
    fireEvent.click(await screen.findByTestId('cert-renew'))
    await screen.findByTestId('renew-sheet')
    await pickDate('renew-issue', '2026-12-01')
    await pickDate('renew-expiry', '2036-11-30')
    fireEvent.click(screen.getByTestId('renew-submit'))
    await waitFor(async () => expect((await getCertificate(db, passport.id))?.supersededById).not.toBeNull())
    const newId = (await getCertificate(db, passport.id))?.supersededById as string
    await waitFor(() => expect(router.state.location.pathname).toBe(`/me/certificates/${newId}`))
    await screen.findByTestId('cert-history-row')

    fireEvent.click(screen.getByTestId('cert-delete'))
    let dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(/The previous version, which expires on \d{2} [A-Z][a-z]{2} \d{4}, becomes the current document again\./)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

    fireEvent.click(within(screen.getByTestId('cert-history-row')).getByRole('button'))
    await waitFor(() => expect(screen.getByTestId('cert-detail')).toHaveAttribute('data-readonly', 'true'))
    expect(screen.getByTestId('cert-delete')).toHaveTextContent('Delete this version')
    fireEvent.click(screen.getByTestId('cert-delete'))
    dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Delete this older version?')
    expect(dialog).toHaveTextContent('This removes this older version and its scans from the renewal history. The current document stays as it is.')
    expect(within(dialog).getAllByRole('button').map((b) => b.textContent)).toEqual(['Cancel', 'Delete this version'])
  })

  it('cancelling the delete keeps everything', async () => {
    const { passport } = await seedRegister()
    await show(`/me/certificates/${passport.id}`)
    fireEvent.click(await screen.findByTestId('cert-delete'))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(await getCertificate(db, passport.id)).not.toBeNull()
  })

  it('keeps the rare fields behind "More details" until opened, and shows them when one has a value', async () => {
    const { passport } = await seedRegister()
    await show(`/me/certificates/${passport.id}`)
    const more = await screen.findByTestId('cert-more-details')
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('cert-field-revalidation')).toBeNull()
    fireEvent.click(more)
    expect(await screen.findByTestId('cert-field-revalidation')).toBeInTheDocument()
    expect(screen.queryByTestId('cert-more-details')).toBeNull()
    cleanup()
    const course = await createCertificate(db, { personId: person.id, typeKey: 'bt', number: 'BT-0000000', issueDate: addDaysYmd(today, -30) ?? today, expiryDate: addMonthsYmd(today, 50) ?? today, trainingCentre: 'Sample Training Centre' })
    await show(`/me/certificates/${course.id}`)
    expect(await screen.findByTestId('cert-course')).toBeInTheDocument()
    expect(screen.getByTestId('cert-field-revalidation')).toBeInTheDocument()
    expect(screen.queryByTestId('cert-more-details')).toBeNull()
  })

  it('puts Cancel and the destructive verb on opposite sides of the delete dialog', async () => {
    const { passport } = await seedRegister()
    await show(`/me/certificates/${passport.id}`)
    fireEvent.click(await screen.findByTestId('cert-delete'))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveClass('mr-auto')
  })

  it('renews on Enter in the number field, and says what is missing on blur', async () => {
    const { passport } = await seedRegister()
    await show(`/me/certificates/${passport.id}`)
    fireEvent.click(await screen.findByTestId('cert-renew'))
    await screen.findByTestId('renew-sheet')
    const number = screen.getByTestId('renew-number')
    fireEvent.change(number, { target: { value: '' } })
    expect(screen.queryByText('Enter the document number.')).toBeNull()
    fireEvent.blur(number)
    expect(await screen.findByText('Enter the document number.')).toBeInTheDocument()
    fireEvent.change(number, { target: { value: 'P0000001B' } })
    await waitFor(() => expect(screen.queryByText('Enter the document number.')).toBeNull())
    await pickDate('renew-issue', '2026-12-01')
    await pickDate('renew-expiry', '2036-11-30')
    fireEvent.keyDown(screen.getByTestId('renew-number'), { key: 'Enter' })
    await waitFor(async () => expect((await getCertificate(db, passport.id))?.supersededById).not.toBeNull())
  })
})
