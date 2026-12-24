/** Mock exam: setting up, answering against the clock, leaving and coming back, handing in, the result. */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { getSetting, studyExamRepo, studyRepo } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import type { StudyQuestion } from '@/domain/study'
import { type StudyExam, emptyItems, examMinutes, markExam } from '@/domain/studyExam'
import { StudyCard } from '@/features/home/cards/StudyCard'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import { BANK } from '../bank'
import ExamResultScreen from '../ExamResultScreen'
import ExamRunScreen from '../ExamRunScreen'
import ExamScreen from '../ExamScreen'
import SessionScreen from '../SessionScreen'
import StudyScreen from '../StudyScreen'

const TODAY = '2026-12-14'
const START = Date.parse(`${TODAY}T10:00:00.000Z`)
const MIN = 60_000
let db: SqlJsDatabase
let me: string

function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + search}</output>
}
const at = (element: React.ReactElement) => (
  <>
    {element}
    <Where />
  </>
)
async function render(route = '/study/exam') {
  return renderWithProviders(at(<ExamScreen />), {
    db,
    route,
    routes: [
      { path: '/study', element: at(<StudyScreen />) },
      { path: '/study/session', element: at(<SessionScreen />) },
      { path: '/study/exam', element: at(<ExamScreen />) },
      { path: '/study/exam/run', element: at(<ExamRunScreen />) },
      { path: '/study/exam/:id', element: at(<ExamResultScreen />) },
      { path: '/home', element: at(<StudyCard />) },
    ],
  })
}
const press = (id: string) => fireEvent.click(screen.getByTestId(id))
const plain = (text: string | null) => text?.replace(/\s/g, ' ')
const byId = new Map(BANK.map((q) => [q.id, q]))
const current = async (): Promise<StudyQuestion> => byId.get((await screen.findByTestId('exam-run')).dataset.question!)!
const choose = (text: string) => fireEvent.click(within(screen.getByTestId('study-choices')).getAllByRole('radio').find((r) => plain(r.textContent) === plain(text))!)
const exams = () => studyExamRepo.list(db, me)
const start = (questions: readonly StudyQuestion[], over: Partial<StudyExam> = {}) =>
  studyExamRepo.start(db, me, { kind: 'short', category: null, seed: 5, passMark: 70, minutes: examMinutes(questions.length), day: TODAY, startedAt: START, items: emptyItems(questions), ...over })
/** A finished exam with the first `right` of ten questions right, one left open. */
async function finished(right: number, over: Partial<StudyExam> = {}): Promise<StudyExam> {
  const exam = await start(BANK.slice(0, 10), over)
  const items = exam.items.map((item, i) => ({ ...item, picked: i < right ? byId.get(item.questionId)!.answer : i === 9 ? null : byId.get(item.questionId)!.wrong[0]!, marked: i === 0 }))
  const marked = markExam({ ...exam, items }, byId, exam.startedAt + 6 * MIN)
  await studyExamRepo.finish(db, me, marked)
  return marked
}
const wake = () => act(() => void document.dispatchEvent(new Event('visibilitychange')))

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(START) })
  db = await makeTestDb()
  me = (await seedAssignment(db)).personId
  useToastStore.setState({ toasts: [] })
})
afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  await db.close()
})

describe('setting up', () => {
  it('a full exam: 60 questions, 90 minutes, ten of each subject, with the chosen pass mark', async () => {
    await render()
    const setup = await screen.findByTestId('exam-setup')
    expect(plain(setup.textContent)).toContain('60 questions in 90 minutes')
    expect(plain(setup.textContent)).toContain('30 questions in 45 minutes')
    expect(screen.getByTestId('exam-results')).toHaveTextContent('appear here after your first mock exam')
    fireEvent.click(within(screen.getByTestId('exam-pass')).getByRole('radio', { name: /75/ }))
    await waitFor(async () => expect((await getSetting(db, 'study')).examPass).toBe(75))
    press('exam-start')
    expect(await screen.findByTestId('exam-run')).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/study/exam/run')
    const [exam] = await exams()
    expect(exam).toMatchObject({ kind: 'full', category: null, passMark: 75, minutes: 90, day: TODAY, startedAt: START, finishedAt: null })
    expect(exam!.items).toHaveLength(60)
    expect(exam!.items.filter((i) => i.category === 'gmdss')).toHaveLength(10)
  })

  it('one subject asks which one', async () => {
    await render()
    await screen.findByTestId('exam-setup')
    expect(screen.queryByRole('button', { name: /Subject/ })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /One subject/ }))
    fireEvent.click(screen.getByRole('button', { name: /Subject/ }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Cargo' }))
    press('exam-start')
    await screen.findByTestId('exam-run')
    const [exam] = await exams()
    expect(exam).toMatchObject({ kind: 'subject', category: 'cargo', minutes: 30 })
    expect(exam!.items.every((i) => i.category === 'cargo')).toBe(true)
  })

  it('while an exam runs, the screen offers that one', async () => {
    await start(BANK.slice(0, 4))
    vi.setSystemTime(START + 2 * MIN)
    await render()
    expect(await screen.findByTestId('exam-running')).toHaveTextContent('4:00')
    expect(screen.queryByTestId('exam-setup')).toBeNull()
    press('exam-continue')
    expect(await screen.findByTestId('exam-run')).toBeInTheDocument()
  })
})

describe('answering', () => {
  it('keeps each answer at once, shows nothing about it, and comes back at the first open question', async () => {
    await start(BANK.slice(0, 4))
    const view = await render('/study/exam/run')
    const first = await current()
    choose(first.wrong[0]!)
    choose(first.answer)
    expect(screen.queryByTestId('study-result')).toBeNull()
    expect(screen.queryByText(first.explanation!)).toBeNull()
    press('exam-mark')
    await waitFor(async () => expect((await exams())[0]!.items[0]).toMatchObject({ picked: first.answer, marked: true, right: null }))
    press('exam-next')
    expect((await current()).id).toBe(BANK[1]!.id)
    press('exam-previous')
    expect((await current()).id).toBe(first.id)
    // The answer still stands and can be changed.
    choose(first.wrong[1]!)
    await waitFor(async () => expect((await exams())[0]!.items[0]!.picked).toBe(first.wrong[1]))
    view.unmount()
    await render('/study/exam/run')
    expect((await current()).id).toBe(BANK[1]!.id)
    // The daily study knows nothing of it.
    expect(await studyRepo.states(db, me)).toEqual([])
  })

  it('jumps to a question from the overview', async () => {
    await start(BANK.slice(0, 4))
    await render('/study/exam/run')
    choose((await current()).answer)
    const map = screen.queryByTestId('exam-map') ?? (press('exam-overview'), await screen.findByTestId('exam-map'))
    expect(within(map).getByRole('button', { name: 'Question 1, Answered' })).toHaveAttribute('aria-current', 'step')
    fireEvent.click(within(map).getByRole('button', { name: 'Question 3, Not answered' }))
    expect((await current()).id).toBe(BANK[2]!.id)
  })

  it('is handed in from the last question, after saying what is still open', async () => {
    await start(BANK.slice(0, 2))
    await render('/study/exam/run')
    choose((await current()).answer)
    press('exam-next')
    await waitFor(() => expect(screen.getByTestId('exam-finish')).toBeInTheDocument())
    press('exam-finish')
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('1 question is not answered')
    fireEvent.click(within(dialog).getByTestId('exam-hand-in-confirm'))
    const result = await screen.findByTestId('exam-result')
    const [exam] = await exams()
    expect(screen.getByTestId('where')).toHaveTextContent(`/study/exam/${exam!.id}`)
    expect(exam!.items.map((i) => i.right)).toEqual([true, false])
    expect(plain(within(result).getByTestId('exam-score').textContent)).toContain('50 %')
    expect(within(result).getByTestId('exam-passed')).toHaveAttribute('data-state', 'not-passed')
  })

  it('can be cancelled: nothing is kept', async () => {
    await start(BANK.slice(0, 2))
    await render('/study/exam/run')
    await current()
    if (!screen.queryByTestId('exam-cancel')) press('exam-overview')
    fireEvent.click(await screen.findByTestId('exam-cancel'))
    fireEvent.click(await screen.findByTestId('exam-cancel-confirm'))
    expect(await screen.findByTestId('exam-setup')).toBeInTheDocument()
    expect(await exams()).toEqual([])
  })
})

describe('the clock', () => {
  it('counts down, turns amber for the last five minutes, and hands the exam in when the time is up', async () => {
    await start(BANK.slice(0, 4))
    await render('/study/exam/run')
    choose((await current()).answer)
    const timer = () => screen.getAllByTestId('exam-timer')[0]!
    expect(plain(timer().textContent)).toContain('6:00')
    expect(timer()).toHaveAttribute('data-last', 'false')
    vi.setSystemTime(START + 90_000)
    wake()
    expect(plain(timer().textContent)).toContain('4:30')
    expect(timer()).toHaveAttribute('data-last', 'true')
    vi.setSystemTime(START + 7 * MIN)
    wake()
    expect(await screen.findByTestId('exam-result')).toHaveTextContent('The time ran out')
    expect((await exams())[0]).toMatchObject({ finishedAt: START + 6 * MIN })
    expect((await exams())[0]!.items[0]!.right).toBe(true)
  })

  it('an exam whose time ran out while the app was closed is marked when the app opens', async () => {
    await start(BANK.slice(0, 4))
    vi.setSystemTime(START + 600 * MIN)
    await render('/study')
    expect(await screen.findByTestId('study-exam')).toHaveAttribute('data-state', 'done')
    expect((await exams())[0]).toMatchObject({ finishedAt: START + 6 * MIN })
  })
})

describe('the result', () => {
  it('shows score, pass mark, time and the missed questions with their right answers', async () => {
    const exam = await finished(7)
    await render(`/study/exam/${exam.id}`)
    const hero = await screen.findByTestId('exam-result-hero')
    expect(hero).toHaveAttribute('data-state', 'passed')
    expect(plain(hero.textContent)).toContain('70 %')
    expect(plain(hero.textContent)).toContain('6 min')
    expect(screen.getAllByTestId('exam-review-line')).toHaveLength(3)
    expect(screen.getByTestId('exam-review')).toHaveTextContent(BANK[8]!.prompt)
    expect(screen.getByTestId('exam-review')).toHaveTextContent('Not answered')
    fireEvent.click(within(screen.getByTestId('exam-review-filter')).getByRole('radio', { name: /All/ }))
    expect(screen.getAllByTestId('exam-review-line')).toHaveLength(10)
    fireEvent.click(within(screen.getByTestId('exam-review-filter')).getByRole('radio', { name: /Look at again/ }))
    expect(screen.getAllByTestId('exam-review-line')).toHaveLength(1)
  })

  it('leads to a study session with the missed questions only', async () => {
    const exam = await finished(8)
    await render(`/study/exam/${exam.id}`)
    fireEvent.click(await screen.findByTestId('exam-practise'))
    const id = (await screen.findByTestId('study-session')).dataset.question
    expect([BANK[8]!.id, BANK[9]!.id]).toContain(id)
    expect(screen.getByTestId('study-session')).toHaveTextContent('0 of 2 done')
  })

  it('can be deleted, and the deletion taken back', async () => {
    const exam = await finished(8)
    await render(`/study/exam/${exam.id}`)
    fireEvent.click(await screen.findByTestId('exam-delete'))
    await screen.findByTestId('exam-home')
    expect(await exams()).toEqual([])
    act(() => useToastStore.getState().toasts[0]!.action!.onAction())
    expect(await screen.findByTestId('exam-result')).toBeInTheDocument()
    expect(await exams()).toHaveLength(1)
  })

  it('says so when it does not exist', async () => {
    await render('/study/exam/nope')
    expect(await screen.findByTestId('exam-missing')).toHaveTextContent('Result not found')
  })

  it('charts the results, oldest first, each with its pass mark', async () => {
    await finished(5, { startedAt: START - 3 * 1440 * MIN, day: '2026-12-11' })
    await finished(9, { startedAt: START - 1440 * MIN, day: '2026-12-13', passMark: 80 })
    await render()
    const chart = await screen.findByTestId('exam-chart')
    expect(chart).toHaveTextContent('Last 2 exams')
    fireEvent.keyDown(within(chart).getByTestId('exam-chart-plot'), { key: 'Home' })
    expect(plain(chart.textContent)).toContain('Short exam, 11 Dec 2026')
    expect(plain(chart.textContent)).toContain('Score 50 %')
    fireEvent.keyDown(within(chart).getByTestId('exam-chart-plot'), { key: 'End' })
    expect(plain(chart.textContent)).toContain('Pass mark 80 %')
    expect(screen.getAllByTestId('exam-row').map((r) => plain(r.textContent))).toEqual([expect.stringContaining('90 %, 9 of 10 right'), expect.stringContaining('50 %, 5 of 10 right')])
  })
})

it('Home shows a running exam and opens it', async () => {
  await start(BANK.slice(0, 4))
  await render('/home')
  const card = await screen.findByTestId('home-study')
  expect(card).toHaveAttribute('data-state', 'exam')
  fireEvent.click(card)
  expect(await screen.findByTestId('exam-run')).toBeInTheDocument()
})
