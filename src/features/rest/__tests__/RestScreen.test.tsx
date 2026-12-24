/** Rest hours: marking a day, the checks, filling from the watches, undo, confirming a plan, clearing, export. */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { fillRestDays, listRestDays, saveRestDay, upsertWatchSchedule } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import type { ShipAssignment } from '@/domain/types'
import { addDaysYmd } from '@/domain/ymd'
import { RestCard } from '@/features/home/cards/RestCard'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

const saveExportFile = vi.fn(async (fileName: string, bytes: Uint8Array, _mime?: string) => ({ fileName, location: 'download' as const, size: bytes.byteLength }))
vi.mock('@/data/platform/files', async (importOriginal) => ({ ...(await importOriginal<object>()), saveExportFile: (name: string, bytes: Uint8Array, mime: string) => saveExportFile(name, bytes, mime) }))

const { default: RestScreen } = await import('../RestScreen')

const TODAY = '2026-12-14'
const NOW = `${TODAY}T10:00:00.000Z`
const WATCH = [
  { startMin: 240, endMin: 480 },
  { startMin: 960, endMin: 1200 },
]
const d = (n: number): string => addDaysYmd(TODAY, n)!
let db: SqlJsDatabase
let contract: ShipAssignment

function Where() {
  const { pathname } = useLocation()
  return <output data-testid="where">{pathname}</output>
}
const page = (
  <>
    <RestScreen autosaveDelay={0} />
    <Where />
  </>
)
async function render(route = '/planner/rest') {
  return renderWithProviders(page, {
    db,
    route,
    routes: [
      { path: '/planner/rest', element: page },
      { path: '/planner/rest/:day', element: page },
      { path: '/home', element: <RestCard /> },
    ],
  })
}
const stored = () => listRestDays(db, contract.personId, '2026-01-01', '2027-12-31')
const usual = (from: number, to: number) =>
  fillRestDays(db, Array.from({ length: to - from + 1 }, (_, i) => ({ personId: contract.personId, assignmentId: contract.id, day: d(from + i), offsetMinutes: 0, work: WATCH })), () => NOW)
const cell = (n: number) => screen.getByTestId('rest-grid').querySelector<HTMLElement>(`[data-cell="${n}"]`)!

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) })
  saveExportFile.mockClear()
  db = await makeTestDb()
  contract = await seedAssignment(db)
  await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: '4-8' })
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  await db.close()
})

describe('marking a day', () => {
  it('nothing recorded is not rest: no figures until the first mark, then the day is saved', async () => {
    await render(`/planner/rest/${d(-1)}`)
    expect(await screen.findByTestId('rest-day-summary')).toHaveTextContent('Nothing is recorded, and that never counts as rest.')
    expect(screen.queryByTestId('rest-rules')).toBeNull()
    expect(cell(8)).toHaveAttribute('data-state', 'none')
    fireEvent.click(cell(8))
    await waitFor(async () => expect(await stored()).toMatchObject([{ day: d(-1), work: [{ startMin: 240, endMin: 270 }], confirmedAt: NOW }]))
    expect(screen.getByTestId('rest-day-summary').textContent).toMatch(/Work 30.min, rest 23.h 30.min/)
  })

  it('two quick taps on a new day make one record with both', async () => {
    await render(`/planner/rest/${d(-1)}`)
    await screen.findByTestId('rest-grid')
    fireEvent.click(cell(8))
    fireEvent.click(cell(9))
    await waitFor(async () => expect((await stored()).map((r) => r.work)).toEqual([[{ startMin: 240, endMin: 300 }]]))
  })

  it('a drag paints every half hour it crosses, and the click after it does not undo the first one', async () => {
    await render(`/planner/rest/${d(-1)}`)
    const grid = await screen.findByTestId('rest-grid')
    const under = vi.fn((x: number) => cell(x))
    Object.assign(document, { elementFromPoint: under })
    fireEvent.pointerDown(cell(8), { button: 0, pointerId: 1 })
    fireEvent.pointerMove(grid, { pointerId: 1, clientX: 15 })
    expect(cell(12)).toHaveAttribute('data-state', 'work')
    fireEvent.pointerUp(grid, { pointerId: 1 })
    fireEvent.click(cell(8))
    await waitFor(async () => expect((await stored())[0]?.work).toEqual([{ startMin: 240, endMin: 480 }]))
    // A pointer the browser takes over for scrolling marks nothing.
    fireEvent.pointerDown(cell(30), { button: 0, pointerId: 2 })
    fireEvent.pointerCancel(grid, { pointerId: 2 })
    expect(cell(30)).toHaveAttribute('data-state', 'rest')
    Reflect.deleteProperty(document, 'elementFromPoint')
  })

  it('works from the keyboard: one tab stop, arrows move, each half hour is named', async () => {
    await render(`/planner/rest/${d(-1)}`)
    const grid = await screen.findByTestId('rest-grid')
    expect(grid.querySelectorAll('[tabindex="0"]')).toHaveLength(1)
    fireEvent.focus(cell(0))
    fireEvent.keyDown(cell(0), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(cell(8))
    fireEvent.keyDown(cell(8), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cell(9))
    expect(cell(9)).toHaveAccessibleName(/04:30.*05:00/)
    expect(cell(9)).toHaveAttribute('aria-pressed', 'false')
  })

  it('keeps every half hour 48 wide: three hours a row where the grid is narrow', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(348)
    await render(`/planner/rest/${d(-1)}`)
    const grid = await screen.findByTestId('rest-grid')
    expect(grid.children).toHaveLength(8)
    fireEvent.keyDown(cell(0), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(cell(6))
    width.mockRestore()
  })

  it('names the breach in words, and the day after its limit is checked again', async () => {
    await usual(-9, -1)
    await saveRestDay(db, { personId: contract.personId, day: d(-1), offsetMinutes: 0, work: [{ startMin: 240, endMin: 720 }, { startMin: 780, endMin: 1200 }] }, () => NOW)
    await render(`/planner/rest/${d(-1)}`)
    const rule = await screen.findByTestId('rest-rule-day')
    expect(rule).toHaveAttribute('data-state', 'breach')
    expect(within(rule).getByText('Breach')).toBeInTheDocument()
    expect(screen.getByTestId('rest-rule-interval')).toHaveAttribute('data-state', 'ok')
  })

  it('a filled day can be undone; clearing asks first and can be undone too', async () => {
    await render(`/planner/rest/${d(-1)}`)
    fireEvent.click(await screen.findByTestId('rest-quick-watches'))
    await waitFor(async () => expect((await stored())[0]?.work).toEqual(WATCH))
    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1))
    useToastStore.getState().toasts[0]!.action!.onAction()
    await waitFor(async () => expect(await stored()).toHaveLength(0))
    fireEvent.click(await screen.findByTestId('rest-quick-rest'))
    fireEvent.click(await screen.findByTestId('rest-clear'))
    expect(await stored()).toHaveLength(1)
    fireEvent.click(await screen.findByTestId('rest-clear-confirm'))
    await waitFor(async () => expect(await stored()).toHaveLength(0))
    useToastStore.getState().toasts.at(-1)!.action!.onAction()
    await waitFor(async () => expect((await stored())[0]?.work).toEqual([]))
  })

  it('the remark is saved without touching the work, and the clock can be put forward', async () => {
    await usual(-1, -1)
    await render(`/planner/rest/${d(-1)}`)
    fireEvent.change(await screen.findByLabelText('Remarks'), { target: { value: 'Pilot at 02:30' } })
    await waitFor(async () => expect((await stored())[0]).toMatchObject({ comment: 'Pilot at 02:30', work: WATCH }))
    fireEvent.click(screen.getByTestId('rest-clock-forward'))
    await waitFor(async () => expect((await stored())[0]?.offsetMinutes).toBe(30))
    expect(screen.getByTestId('rest-clock').textContent).toMatch(/UTC\+00:30/)
  })
})

describe('the month', () => {
  it('a day planned before it was over waits to be confirmed', async () => {
    const early = () => `${d(-1)}T06:00:00.000Z`
    await saveRestDay(db, { personId: contract.personId, day: d(-1), offsetMinutes: 0, work: WATCH }, early)
    await render()
    fireEvent.click(await screen.findByTestId('rest-check-planned'))
    fireEvent.click(await screen.findByTestId('rest-confirm-day'))
    await waitFor(async () => expect((await stored())[0]?.confirmedAt).toBe(NOW))
  })

  it('fills only the days without a record, from the watches, with Undo', async () => {
    await saveRestDay(db, { personId: contract.personId, day: d(-2), offsetMinutes: 0, work: [] }, () => NOW)
    await render()
    // The last 24 h are not recorded: filling them is the one thing the hero asks for, and it is asked once.
    fireEvent.click(await screen.findByRole('button', { name: 'Fill from my watches' }))
    await waitFor(async () => expect((await stored()).length).toBeGreaterThan(5))
    const days = await stored()
    expect(days.find((r) => r.day === d(-2))?.work).toEqual([])
    // Today is filled too, so the time to stop can be given, but it is not over: a plan, not a record.
    expect(days.at(-1)).toMatchObject({ day: TODAY, confirmedAt: null })
    expect(days.filter((r) => r.day < TODAY).every((r) => r.confirmedAt === NOW)).toBe(true)
    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1))
    useToastStore.getState().toasts[0]!.action!.onAction()
    await waitFor(async () => expect((await stored()).map((r) => r.day)).toEqual([d(-2)]))
  })

  it('a row opens its day; an address that is no date shows the month', async () => {
    await usual(-9, -1)
    await render('/planner/rest/nonsense')
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/rest$/))
    const rows = await screen.findAllByTestId('rest-row')
    const row = rows.find((r) => /Sun.13/.test(r.textContent ?? ''))!
    fireEvent.click(row.matches('button') ? row : within(row).getByRole('button'))
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(`/planner/rest/${d(-1)}`))
    expect(await screen.findByTestId('rest-day')).toHaveAttribute('data-day', d(-1))
  })

  it('exports the month as PDF and CSV and says what is missing from it', async () => {
    await usual(-5, -1)
    await render()
    fireEvent.click(await screen.findByTestId('rest-export'))
    const sheet = await screen.findByTestId('rest-export-sheet')
    expect(sheet).toHaveTextContent('5 days recorded')
    expect(sheet).toHaveTextContent('Today and later days are left blank.')
    fireEvent.click(screen.getByTestId('rest-export-csv'))
    await waitFor(() => expect(saveExportFile).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByTestId('rest-export-pdf'))
    await waitFor(() => expect(saveExportFile).toHaveBeenCalledTimes(2), { timeout: 5000 })
    expect(saveExportFile.mock.calls.map((c) => c[0])).toEqual(['Rest-hours_2026-12.csv', 'Rest-hours_2026-12.pdf'])
    expect(await screen.findByText(/Rest-hours_2026-12\.pdf/)).toBeInTheDocument()
  })

  it('an empty month has nothing to export', async () => {
    await render()
    fireEvent.click(await screen.findByTestId('rest-export'))
    expect(await screen.findByTestId('rest-export-sheet')).toHaveTextContent('Nothing is recorded in this month')
    expect(screen.queryByTestId('rest-export-pdf')).toBeNull()
  })
})

describe('Home', () => {
  it('gives the latest time to stop work once the last 24 h are recorded', async () => {
    await usual(-9, -1)
    await saveRestDay(db, { personId: contract.personId, day: TODAY, offsetMinutes: 0, work: WATCH }, () => NOW)
    await render('/home')
    const card = await screen.findByTestId('home-rest')
    expect(card).toHaveAttribute('data-state', 'ok')
    // Rest 20–04 and 08–10 makes 10 h. Working on from 10:00, at 20:00 the 24 h behind hold just those 10 h.
    expect(card).toHaveTextContent('20:00')
    expect(card).toHaveTextContent('Latest time to stop work')
  })

  it('says when the last 24 h are not recorded, and never guesses a time', async () => {
    await usual(-9, -3)
    await render('/home')
    const card = await screen.findByTestId('home-rest')
    expect(card).toHaveAttribute('data-state', 'unknown')
    expect(card).not.toHaveTextContent('Latest time to stop work')
    expect(within(card).getByRole('button', { name: /Record the last 24/ })).toBeInTheDocument()
  })
})
