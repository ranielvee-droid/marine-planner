import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createCertificate, createHomeLeavePlan } from '@/data/repositories'
import { addMonthsYmd, todayYmd } from '@/domain/ymd'
import type { ShipAssignment } from '@/domain/types'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import { CertificatesSummaryCard } from '../CertificatesSummaryCard'
import NextContractScreen from '../NextContractScreen'

let db: SqlJsDatabase
let contract: ShipAssignment
const today = todayYmd(new Date(), 'utc')
const m = (ymd: string, months: number) => addMonthsYmd(ymd, months) ?? ymd

beforeEach(async () => {
  db = await makeTestDb()
  contract = await seedAssignment(db, { signOnDate: m(today, -1), contractMonths: 6 })
})
afterEach(async () => {
  cleanup()
  await db.close()
})

async function seedDocs() {
  const signOff = contract.plannedSignOffDate as string
  await createCertificate(db, { personId: contract.personId, typeKey: 'passport', number: 'P0000000A', issueDate: m(today, -100), expiryDate: m(signOff, 3) })
  await createCertificate(db, { personId: contract.personId, typeKey: 'medical', number: 'MED-1', issueDate: m(today, -1), expiryDate: m(signOff, 12) })
  await createCertificate(db, { personId: contract.personId, typeKey: 'coe', number: 'COE-1', issueDate: m(today, -10), expiryDate: m(signOff, 24), workflow: 'submitted_to_agency' })
}

describe('Next-contract check', () => {
  it('lists what fails at the planned sign-off with its own date and a placard carrying the shortfall, and what is already in progress', async () => {
    await seedDocs()
    await renderWithProviders(<NextContractScreen />, { db, route: '/me/certificates/next-contract' })
    const result = await screen.findByTestId('next-result')
    expect(result).toHaveAttribute('data-failing', '1')
    const issue = within(result).getByTestId('next-issue')
    expect(issue).toHaveTextContent('Passport')
    expect(within(issue).getByTestId('next-issue-date')).toHaveTextContent(/^Expires \d{2} [A-Z][a-z]{2} \d{4}$/)
    expect(within(issue).getByTestId('next-issue-chip')).toHaveTextContent(/^\d+ days short$/)
    expect(issue).toHaveTextContent('Passports and visas need 6 months left on that date.')
    expect(within(issue).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/^\/me\/certificates\//))
    expect(screen.getByTestId('next-in-progress')).toHaveTextContent('Flag endorsement (COE)')
    expect(screen.getByTestId('next-in-progress')).toHaveTextContent('Submitted to agency')
  })

  it('switches to the next joining date of the home-leave plan, and shows OK when nothing fails', async () => {
    const signOff = contract.plannedSignOffDate as string
    await createCertificate(db, { personId: contract.personId, typeKey: 'bt', number: 'BT-1', issueDate: m(today, -1), expiryDate: m(signOff, 2) })
    await createHomeLeavePlan(db, { personId: contract.personId, assignmentId: contract.id, leaveStartDate: signOff, plannedLeaveDays: 60, targetJoiningDate: m(signOff, 3) })
    await renderWithProviders(<NextContractScreen />, { db, route: '/me/certificates/next-contract' })
    expect(await screen.findByTestId('next-ok')).toHaveTextContent('OK')
    fireEvent.click(within(screen.getByTestId('next-basis')).getByRole('radio', { name: 'Next joining' }))
    await waitFor(() => expect(screen.getByTestId('next-result')).toHaveAttribute('data-failing', '1'))
    expect(screen.getByTestId('next-issue')).toHaveTextContent('Basic training (BT)')
  })

  it('without a sign-off or joining date it says what is needed', async () => {
    const other = await makeTestDb()
    try {
      const { seedPerson } = await import('@/test/utils')
      await seedPerson(other)
      await renderWithProviders(<NextContractScreen />, { db: other, route: '/me/certificates/next-contract' })
      expect(await screen.findByText('No date to check against')).toBeInTheDocument()
    } finally {
      cleanup()
      await other.close()
    }
  })
})

describe('CertificatesSummaryCard', () => {
  it('shows the counts as placards and the next-contract result, and the whole card opens Documents', async () => {
    await seedDocs()
    await renderWithProviders(<CertificatesSummaryCard />, { db })
    const card = await screen.findByTestId('cert-summary')
    await waitFor(() => expect(within(card).getByTestId('cert-summary-counts')).toHaveTextContent('3 valid'))
    expect(card).toHaveAttribute('role', 'button')
    expect(card).toHaveAccessibleName('Documents')
    expect(within(card).getByTestId('cert-summary-next')).toHaveTextContent(/1 needs attention before/)
    expect(within(card).getAllByTestId('status-icon').length).toBeGreaterThan(0)
  })
})
