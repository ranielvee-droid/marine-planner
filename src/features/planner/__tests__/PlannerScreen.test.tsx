/** The duty calendar: agenda, views, the empty state, add, one-tap status, delete; phone and tablet layouts. */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createJobOrder, getJobOrder, getSetting, listJobOrders, upsertWatchSchedule } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { addDaysYmd } from '@/domain/ymd'
import type { ShipAssignment } from '@/domain/types'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import PlannerScreen from '../PlannerScreen'

let db: SqlJsDatabase
let contract: ShipAssignment
const today = new Date().toISOString().slice(0, 10)

function routes() {
  return [
    { path: '/planner', element: <PlannerScreen autosaveDelay={0} /> },
    { path: '/planner/jobs/new', element: <PlannerScreen autosaveDelay={0} /> },
    { path: '/planner/jobs/:jobId', element: <PlannerScreen autosaveDelay={0} /> },
  ]
}

async function render(route = '/planner') {
  return renderWithProviders(<PlannerScreen autosaveDelay={0} />, { db, route, routes: routes() })
}

beforeEach(async () => {
  db = await makeTestDb()
  contract = await seedAssignment(db)
  await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: '4-8' })
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await db.close()
})

/** A tablet-landscape window (1973 dp wide): every min-width query matches; portrait does not. */
function tabletLandscape(): void {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: /min-width/.test(query) && !/orientation: portrait/.test(query),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  )
}

/** A window `width` dp wide, in portrait: min-width queries match up to that width. */
function windowWidth(width: number): void {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: /orientation: portrait/.test(query) || Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? Infinity) <= width,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  )
}

describe('PlannerScreen', () => {
  it('a new user: the empty state names the next step, with one primary and no FAB beside it; the watches still show', async () => {
    await render()
    const empty = await screen.findByTestId('planner-empty')
    expect(within(empty).getByText('No job orders yet')).toBeInTheDocument()
    const cta = within(empty).getByRole('button', { name: 'Add your first job order' })
    expect(screen.queryByTestId('planner-add')).toBeNull()
    expect(screen.getAllByTestId('planner-watch-row')).toHaveLength(2)
    expect(screen.getByTestId('planner-watch-source')).toHaveTextContent('Watches come from your watch schedule on the Ship tab.')
    // The old "coming soon" landing is gone.
    expect(screen.queryByText(/arrive in app updates/)).toBeNull()
    fireEvent.click(cta)
    expect(await screen.findByTestId('planner-new')).toBeInTheDocument()
  })

  it('adds a job order with a due time: title validated on blur, the time read liberally, then the job opens', async () => {
    const { router } = await render('/planner/jobs/new')
    await screen.findByTestId('planner-new')
    const title = screen.getByLabelText(/^Title/)
    fireEvent.blur(title)
    expect(await screen.findByText('Enter a title for the job order.')).toBeInTheDocument()
    fireEvent.change(title, { target: { value: 'Check the gangway net' } })
    await waitFor(() => expect(screen.queryByText('Enter a title for the job order.')).toBeNull())
    fireEvent.click(within(screen.getByTestId('planner-given-by-pills')).getByRole('button', { name: 'Chief Mate' }))
    const time = screen.getByLabelText('Due time')
    fireEvent.change(time, { target: { value: '25:00' } })
    fireEvent.blur(time)
    expect(await screen.findByText('Enter a time such as 14:30.')).toBeInTheDocument()
    fireEvent.change(time, { target: { value: '2359' } })
    fireEvent.blur(time)
    expect(time).toHaveValue('23:59')
    fireEvent.click(screen.getByTestId('planner-new-submit'))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/planner\/jobs\/[\w-]+$/))
    const [job] = await listJobOrders(db, contract.personId)
    expect(job).toMatchObject({ title: 'Check the gangway net', givenBy: 'Chief Mate', assignmentId: contract.id, reminder: 'hour_before', due: { hasTime: true } })
    expect(await screen.findByTestId('planner-job-detail')).toHaveAttribute('data-job-id', job!.id)
  })

  it('one tap starts a job, one tap marks it done; done stays in the agenda, struck through, until Show done is off', async () => {
    const job = await createJobOrder(db, { personId: contract.personId, assignmentId: contract.id, title: 'Correct the charts', due: { date: today, time: null, offsetMinutes: 0 } })
    await render(`/planner/jobs/${job.id}`)
    fireEvent.click(await screen.findByTestId('planner-start'))
    await waitFor(async () => expect((await getJobOrder(db, job.id))?.status).toBe('in_progress'))
    expect(await screen.findByText('In progress')).toBeInTheDocument()
    expect(screen.queryByTestId('planner-start')).toBeNull()
    fireEvent.click(screen.getByTestId('planner-mark-done'))
    await waitFor(async () => expect((await getJobOrder(db, job.id))?.doneAt).not.toBeNull())
    expect(await screen.findByTestId('planner-reopen')).toBeInTheDocument()
    cleanup()
    await render('/planner?view=day')
    const row = await screen.findByTestId('planner-job-row')
    expect(row).toHaveAttribute('data-status', 'done')
    expect(within(row).getByTestId('planner-job-title').className).toMatch(/line-through/)
    fireEvent.click(screen.getByTestId('planner-show-done'))
    await waitFor(() => expect(screen.queryByTestId('planner-job-row')).toBeNull())
    expect((await getSetting(db, 'planner')).showDone).toBe(false)
  })

  it('pins overdue work on top with its placard, keeps in-progress work in sight, and switches views', async () => {
    await createJobOrder(db, { personId: contract.personId, assignmentId: contract.id, title: 'Check the pilot ladder', due: { date: addDaysYmd(today, -2)!, time: '10:00', offsetMinutes: 0 } })
    await createJobOrder(db, { personId: contract.personId, assignmentId: contract.id, title: 'Plan the drill', status: 'in_progress', due: { date: addDaysYmd(today, 20)!, offsetMinutes: 0 } })
    await render('/planner?view=day')
    const overdue = await screen.findByTestId('planner-group-overdue')
    expect(within(overdue).getByText('Check the pilot ladder')).toBeInTheDocument()
    expect(within(overdue).getByText(/^Overdue \d+ d$/)).toBeInTheDocument()
    expect(within(screen.getByTestId('planner-group-in-progress')).getByText('Plan the drill')).toBeInTheDocument()
    expect(screen.getByTestId('planner-calendar')).toHaveAttribute('data-shape', 'week')
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }))
    await waitFor(() => expect(screen.getByTestId('planner-calendar')).toHaveAttribute('data-shape', 'month'))
    expect((await getSetting(db, 'planner')).view).toBe('month')
    fireEvent.click(screen.getByRole('radio', { name: 'Week' }))
    await waitFor(() => expect(screen.getByTestId('planner-agenda')).toHaveAttribute('data-view', 'week'))
    expect(screen.getAllByTestId('planner-day-section')).toHaveLength(7)
    expect(screen.getByTestId('planner-week-watches')).toHaveTextContent('04:00–08:00, 16:00–20:00')
    // The week is one raised list with a flat heading per day, never a container per day (craft rule D7).
    const week = screen.getByTestId('planner-week-list')
    for (const section of screen.getAllByTestId('planner-day-section')) expect(week).toContainElement(section)
    // A pinned row's date and time read as one figure: "Due" in the UI face, the whole date-time in mono.
    const due = within(screen.getByTestId('planner-group-overdue')).getByTestId('planner-job-due')
    expect(due).toHaveTextContent(/^Due \d{2}\s\w{3}\s\d{4}, 10:00$/)
    expect(due.querySelector('.numerals')).toHaveTextContent(/^\d{2}\s\w{3}\s\d{4}, 10:00$/)
    // Today is marked in the calendar and in the agenda.
    expect(document.querySelector(`[data-testid="planner-day"][data-day="${today}"]`)).toHaveAttribute('aria-current', 'date')
  })

  it('deletes with a confirm, the destructive verb far from Cancel', async () => {
    const job = await createJobOrder(db, { personId: contract.personId, assignmentId: contract.id, title: 'Old job', due: { date: today, offsetMinutes: 0 } })
    const { router } = await render(`/planner/jobs/${job.id}`)
    const del = await screen.findByTestId('planner-delete')
    expect(del).toHaveAttribute('data-variant', 'danger-ghost')
    fireEvent.click(del)
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Delete this job order?')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByTestId('planner-delete-confirm'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/planner'))
    expect(await getJobOrder(db, job.id)).toBeNull()
  })

  it('autosaves a field on edit', async () => {
    const job = await createJobOrder(db, { personId: contract.personId, title: 'Typo', due: { date: today, offsetMinutes: 0 } })
    await render(`/planner/jobs/${job.id}`)
    const title = await screen.findByLabelText(/^Title/)
    fireEvent.change(title, { target: { value: 'Fixed title' } })
    fireEvent.blur(title)
    await waitFor(async () => expect((await getJobOrder(db, job.id))?.title).toBe('Fixed title'))
  })

  it('tablet landscape: calendar left, agenda in the middle, the job on the right; a missing job says so', async () => {
    tabletLandscape()
    const job = await createJobOrder(db, { personId: contract.personId, assignmentId: contract.id, title: 'Beside the agenda', due: { date: today, offsetMinutes: 0 } })
    await render(`/planner/jobs/${job.id}?date=${today}`)
    const planner = await screen.findByTestId('planner')
    expect(planner).toHaveAttribute('data-layout', 'landscape')
    expect(screen.getByTestId('planner-calendar-panel')).toBeInTheDocument()
    expect(screen.getByTestId('planner-agenda-panel')).toBeInTheDocument()
    expect(await screen.findByTestId('planner-job-detail')).toBeInTheDocument()
    // The filled Add sits in the calendar panel; no FAB on tablets.
    expect(screen.getByTestId('planner-add')).toHaveTextContent('Add job order')
    expect(document.querySelector('[data-fab]')).toBeNull()
    cleanup()
    await render('/planner/jobs/not-a-job')
    expect(await screen.findByTestId('planner-job-missing')).toBeInTheDocument()
  })

  it('medium tablet (900 dp): one pane with the Segmented view switch; a job opens over the calendar with its own Back', async () => {
    windowWidth(900)
    const job = await createJobOrder(db, { personId: contract.personId, assignmentId: contract.id, title: 'Over the calendar', due: { date: today, offsetMinutes: 0 } })
    const { router } = await render(`/planner?date=${today}`)
    const planner = await screen.findByTestId('planner')
    expect(planner).toHaveAttribute('data-layout', 'single')
    expect(within(screen.getByTestId('planner-view')).getByRole('radiogroup')).toBeInTheDocument()
    expect(screen.queryByTestId('planner-choose')).toBeNull()
    fireEvent.click(within(await screen.findByTestId('planner-job-row')).getByRole('button'))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/planner/jobs/${job.id}`))
    expect(await screen.findByTestId('planner-job-detail')).toBeInTheDocument()
    expect(screen.queryByTestId('planner-agenda')).toBeNull()
    fireEvent.click(within(screen.getByTestId('planner-back')).getByRole('button', { name: 'Back to the calendar' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/planner'))
    expect(await screen.findByTestId('planner-agenda')).toBeInTheDocument()
  })
})
