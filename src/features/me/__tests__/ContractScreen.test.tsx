import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createCertificate, getAllSettings, listHomeLeavePlans } from '@/data/repositories'
import { addDaysYmd, addMonthsYmd } from '@/domain/ymd'
import { formatYmdDisplay } from '@/design/dates'
import { contractSummary } from '@/features/home/dashboard'
import { todayYmd } from '@/lib/dates'
import { makeTestDb, seedAssignment } from '@/test/utils'

import { renderMe } from './renderMe'

let db: SqlJsDatabase
let today: string

beforeEach(async () => {
  db = await makeTestDb()
  today = todayYmd((await getAllSettings(db)).time.zoneOffsetMinutes)
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('Contract tracker', () => {
  it('shows "day N of M" exactly as Home does, the countdown, and links to Ship to edit', async () => {
    const a = await seedAssignment(db, { signOnDate: addDaysYmd(today, -45), contractMonths: 6 })
    const home = contractSummary(a, today)
    const { router } = await renderMe(db, '/me/contract')
    expect(await screen.findByTestId('me-contract-day')).toHaveTextContent(`Day ${home.contractDay} of ${home.totalDays} (sign-on day counted)`)
    expect(home.contractDay).toBe(46)
    expect(screen.getByTestId('me-contract-days')).toHaveTextContent(String(home.daysRemaining))
    expect(screen.getByRole('progressbar', { name: 'Contract progress' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('me-contract-edit'))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/ship/${a.shipId}`))
  })
})

describe('Home-leave planner', () => {
  it('defaults the leave start to the planned sign-off and works out the leave days', async () => {
    const a = await seedAssignment(db, { signOnDate: addDaysYmd(today, -45), contractMonths: 6 })
    await renderMe(db, '/me/contract')
    const start = await screen.findByTestId('me-leave-start')
    expect(start).toHaveAttribute('data-value', a.plannedSignOffDate)
    expect(screen.getByText(/Your planned sign-off date/)).toBeInTheDocument()
    const days = screen.getByTestId('me-leave-days')
    fireEvent.change(days, { target: { value: '60' } })
    fireEvent.blur(days)
    await waitFor(async () => expect((await listHomeLeavePlans(db, a.personId))[0]?.plannedLeaveDays).toBe(60))
    const plan = (await listHomeLeavePlans(db, a.personId))[0]!
    expect(plan.leaveStartDate).toBe(a.plannedSignOffDate)
    expect(plan.assignmentId).toBe(a.id)
    expect(plan.leaveEndDate).toBe(addDaysYmd(a.plannedSignOffDate!, 59))
    // Before the leave starts, all 60 days remain.
    await waitFor(() => expect(screen.getByTestId('me-leave-remaining')).toHaveTextContent('60'))
    expect(screen.getByTestId('me-leave-end')).toHaveAttribute('data-value', addDaysYmd(a.plannedSignOffDate!, 59))
  })

  it('lists the documents that expire before the target joining date and links to the next-contract check', async () => {
    const a = await seedAssignment(db, { signOnDate: addDaysYmd(today, -45), contractMonths: 6 })
    const joining = addDaysYmd(a.plannedSignOffDate!, 75)!
    await createCertificate(db, { personId: a.personId, typeKey: 'medical', number: 'MED-0000000', issueDate: addDaysYmd(today, -300), expiryDate: addDaysYmd(today, 20) })
    await createCertificate(db, { personId: a.personId, typeKey: 'passport', number: 'P0000000A', issueDate: addMonthsYmd(today, -100), expiryDate: addMonthsYmd(today, 10) })
    await createCertificate(db, { personId: a.personId, typeKey: 'bt', number: 'BT-0000000', issueDate: addMonthsYmd(today, -10), expiryDate: addMonthsYmd(today, 40) })
    const { createHomeLeavePlan } = await import('@/data/repositories')
    await createHomeLeavePlan(db, { personId: a.personId, assignmentId: a.id, leaveStartDate: a.plannedSignOffDate, plannedLeaveDays: 60, targetJoiningDate: joining })
    const { router } = await renderMe(db, '/me/contract')
    const docs = await screen.findByTestId('me-leave-doc-list')
    expect(within(docs).getAllByRole('listitem')).toHaveLength(2)
    expect(docs).toHaveTextContent(/Medical/)
    expect(docs).toHaveTextContent(/Passport/)
    expect(docs).toHaveTextContent('under 6 months left when you join')
    // The document's own expiry, with a leading zero, not "Expires before".
    expect(docs).toHaveTextContent(`Expires ${formatYmdDisplay(addDaysYmd(today, 20)!, 'en')}`)
    expect(docs).not.toHaveTextContent('Expires before')
    expect(docs).not.toHaveTextContent(/Basic training/i)
    // Status words are the document words; "Renew" is a separate action that opens the document.
    expect(within(docs).getAllByText('Expiring soon')).toHaveLength(2)
    const renew = within(docs).getAllByRole('button', { name: /^Renew/ })
    expect(renew).toHaveLength(2)
    fireEvent.click(renew[0]!)
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/me\/certificates\/[^/]+$/))
    await router.navigate('/me/contract')
    await screen.findByTestId('me-leave-doc-list')
    expect(screen.getByTestId('me-leave-joining')).toHaveAttribute('data-value', joining)
    fireEvent.click(screen.getByTestId('me-leave-docs-link'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/me/certificates/next-contract'))
  })

  it('shows no contract with a way to the Ship tab', async () => {
    const a = await seedAssignment(db)
    const { updateAssignment } = await import('@/data/repositories')
    await updateAssignment(db, a.id, { signOffDate: '2026-11-01', isCurrent: false })
    await renderMe(db, '/me/contract')
    expect(await screen.findByText('No current contract')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open Ship tab' })).toBeInTheDocument()
  })
})
