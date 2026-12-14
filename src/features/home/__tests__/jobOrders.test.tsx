/** Home and the duty calendar: today's job orders in Today's duties, overdue job orders in the Overdue tile. */
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createJobOrder, deleteAssignment, upsertWatchSchedule } from '@/data/repositories'
import { addDaysYmd } from '@/domain/ymd'
import type { ShipAssignment } from '@/domain/types'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import DashboardRoute from '../DashboardRoute'
import { createJobOrdersProvider } from '../jobOrdersProvider'

let db: SqlJsDatabase
let contract: ShipAssignment
const today = new Date().toISOString().slice(0, 10)

beforeEach(async () => {
  db = await makeTestDb()
  contract = await seedAssignment(db)
  await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: '8-12' })
})
afterEach(async () => {
  cleanup()
  await db.close()
})

describe('Home with job orders', () => {
  it("lists today's job orders in Today's duties, due time first, done ones muted, each opening its job", async () => {
    const personId = contract.personId
    await createJobOrder(db, { personId, assignmentId: contract.id, title: 'Any time today', due: { date: today, offsetMinutes: 0 } })
    const early = await createJobOrder(db, { personId, assignmentId: contract.id, title: 'First thing', due: { date: today, time: '00:01', offsetMinutes: 0 } })
    await createJobOrder(db, { personId, assignmentId: contract.id, title: 'Done already', status: 'done', due: { date: today, time: '00:00', offsetMinutes: 0 } })
    await createJobOrder(db, { personId, assignmentId: contract.id, title: 'Tomorrow', due: { date: addDaysYmd(today, 1)!, offsetMinutes: 0 } })
    await renderWithProviders(<DashboardRoute />, { db })
    const list = await screen.findByTestId('home-jobs-list')
    const rows = within(list).getAllByTestId('home-job')
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/^00:00Done already/), expect.stringMatching(/^00:01First thing/), expect.stringMatching(/^Any timeAny time today/)])
    expect(rows[0]).toHaveAttribute('data-health', 'done')
    expect(within(rows[1]!).getByRole('link')).toHaveAttribute('href', `/planner/jobs/${early.id}`)
    // A job whose time has passed today is flagged with the placard: icon and word.
    if (Date.now() > Date.parse(`${today}T00:01:00.000Z`)) expect(within(rows[1]!).getByText(/^Overdue/)).toBeInTheDocument()
    // The watches are still there.
    expect(screen.getByTestId('home-watches')).toBeInTheDocument()
  })

  it('an empty day says so and offers the planner', async () => {
    await renderWithProviders(<DashboardRoute />, { db })
    expect(await screen.findByTestId('home-jobs-none')).toHaveTextContent('No job orders are due today.')
    expect(screen.getByTestId('home-open-planner')).toHaveAttribute('href', '/planner')
  })

  it('overdue job orders join the documents in the Overdue tile with their own icon and status words', async () => {
    const late = await createJobOrder(db, { personId: contract.personId, assignmentId: contract.id, title: 'Check the pilot ladder', due: { date: addDaysYmd(today, -3)!, time: '10:00', offsetMinutes: 0 } })
    await renderWithProviders(<DashboardRoute />, { db })
    const item = await screen.findByTestId('home-overdue-item')
    expect(item).toHaveAttribute('data-source', 'jobOrder')
    expect(within(item).getByText('Check the pilot ladder')).toBeInTheDocument()
    expect(within(item).getByText(/^Overdue \d+ d$/)).toBeInTheDocument()
    expect(item.querySelector('svg.lucide-clipboard-list')).not.toBeNull()
    expect(within(item).getByRole('link')).toHaveAttribute('href', `/planner/jobs/${late.id}`)
    expect(screen.getByTestId('home-overdue-count')).toHaveTextContent('1')
  })

  it('the provider keeps the Planner scope: a finished contract’s jobs, and done jobs, are not overdue on Home', async () => {
    const provider = createJobOrdersProvider(() => Date.parse(`${today}T12:00:00.000Z`))
    const due = { date: addDaysYmd(today, -1)!, offsetMinutes: 0 }
    const old = await seedAssignment(db, { personId: contract.personId, isCurrent: false })
    await createJobOrder(db, { personId: contract.personId, assignmentId: old.id, title: 'Last ship', due })
    await createJobOrder(db, { personId: contract.personId, assignmentId: contract.id, title: 'Done', status: 'done', due })
    const mine = await createJobOrder(db, { personId: contract.personId, title: 'Untied', due })
    const items = await provider.overdue({ db, today, windowMonths: 3 })
    expect(items.map((i) => [i.title, i.source, i.daysLeft, i.statusLabel])).toEqual([['Untied', 'jobOrder', -1, 'Overdue 12 h']])
    expect(items[0]?.href).toBe(`/planner/jobs/${mine.id}`)
    expect(await provider.expiringSoon({ db, today, windowMonths: 3 })).toEqual([])
    await deleteAssignment(db, contract.id)
    expect((await provider.overdue({ db, today, windowMonths: 3 })).map((i) => i.title)).toEqual(['Untied'])
  })
})
