/** Exam study: today's questions, a session, the bank, own questions, and the Home card. */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { patchSetting, studyRepo } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import type { StudyQuestion } from '@/domain/study'
import { StudyCard } from '@/features/home/cards/StudyCard'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import { BANK } from '../bank'
import QuestionsScreen from '../QuestionsScreen'
import SessionScreen from '../SessionScreen'
import StudyScreen from '../StudyScreen'

const TODAY = '2026-12-14'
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
async function render(route = '/study') {
  const bank = at(<QuestionsScreen />)
  return renderWithProviders(at(<StudyScreen />), {
    db,
    route,
    routes: [
      { path: '/study', element: at(<StudyScreen />) },
      { path: '/study/session', element: at(<SessionScreen />) },
      { path: '/study/questions', element: bank },
      { path: '/study/questions/new', element: bank },
      { path: '/study/questions/:id', element: bank },
      { path: '/study/questions/:id/edit', element: bank },
      { path: '/home', element: at(<StudyCard />) },
    ],
  })
}
const states = () => studyRepo.states(db, me)
const own = (over: object = {}): Promise<StudyQuestion> => studyRepo.save(db, me, { category: 'cargo', prompt: 'My own question', answer: 'Yes', wrong: ['No'], ...over })
const current = async (): Promise<StudyQuestion> => {
  const id = (await screen.findByTestId('study-session')).dataset.question
  const all = [...(await studyRepo.questions(db, me)), ...BANK]
  return all.find((q) => q.id === id)!
}
/** Figures keep a number and its unit together with a no-break space. */
const plain = (text: string | null) => text?.replace(/\s/g, ' ')
const choose = (text: string) => fireEvent.click(screen.getAllByRole('radio').find((r) => plain(r.textContent) === plain(text))!)
const press = (id: string) => fireEvent.click(screen.getByTestId(id))

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00.000Z`) })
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

describe('overview', () => {
  it('starts with ten new questions, all six subjects, and no chart before the first answer', async () => {
    await render()
    expect(await screen.findByTestId('study-hero')).toHaveTextContent('10questions left today')
    expect(screen.getByTestId('study-due')).toHaveTextContent('0')
    expect(screen.getAllByTestId(/^study-subject-/)).toHaveLength(6)
    expect(screen.getByTestId('study-subject-navigation')).toHaveTextContent('0 known, 0 learning, 46 not asked yet')
    expect(screen.queryByTestId('study-chart')).toBeNull()
    press('study-start')
    expect(await screen.findByTestId('study-session')).toBeInTheDocument()
  })

  it('the number of new questions a day is a choice and is kept', async () => {
    await render()
    const pills = await screen.findByTestId('study-new-per-day')
    fireEvent.click(within(pills).getByRole('radio', { name: 'None' }))
    await waitFor(() => expect(screen.getByTestId('study-hero')).toHaveAttribute('data-state', 'done'))
    expect(screen.getByTestId('study-hero')).toHaveTextContent('Nothing to repeat today')
    press('study-practise')
    expect(await screen.findByTestId('where')).toHaveTextContent('/study/session?practice=1')
  })

  it('charts right and wrong answers per day and reads one day by key', async () => {
    await studyRepo.record(db, me, { id: 'nav-001', category: 'navigation' }, 'right', TODAY)
    await studyRepo.record(db, me, { id: 'nav-002', category: 'navigation' }, 'wrong', '2026-12-13')
    await render()
    const chart = await screen.findByTestId('study-chart')
    expect(within(chart).getByTestId('study-chart-day')).toHaveTextContent('Last 14 days')
    const plot = within(chart).getByTestId('study-chart-plot')
    expect(plot).toHaveAccessibleName(/1 right, 1 wrong/)
    fireEvent.keyDown(plot, { key: 'ArrowLeft' })
    expect(within(chart).getByTestId('study-chart-day').textContent).toMatch(/14\sDec\s2026/)
    fireEvent.keyDown(plot, { key: 'ArrowLeft' })
    expect(within(chart).getByTestId('study-chart-day').textContent).toMatch(/13\sDec\s2026/)
    expect(within(chart).getByText('0 right')).toBeInTheDocument()
    expect(within(chart).getAllByRole('row')).toHaveLength(15)
  })
})

describe('a session', () => {
  it('checks an answer, explains it, says when it returns, and stores it at once', async () => {
    await render('/study/session')
    const question = await current()
    expect(screen.getByTestId('study-check')).toBeDisabled()
    choose(question.answer)
    press('study-check')
    expect(await screen.findByTestId('study-result')).toHaveAttribute('data-state', 'right')
    expect(screen.getByTestId('study-explanation')).toHaveTextContent(question.explanation!.slice(0, 20))
    expect(screen.getByTestId('study-returns').textContent).toMatch(/Returns on 16\sDec\s2026/)
    expect(await states()).toMatchObject([{ questionId: question.id, step: 1, asked: 1, right: 1 }])
    // A checked answer can no longer be changed.
    fireEvent.click(screen.getAllByRole('radio').at(-1)!)
    expect(screen.getByTestId('study-result')).toHaveAttribute('data-state', 'right')
  })

  it('"I guessed" brings a right answer back tomorrow', async () => {
    await render('/study/session')
    const question = await current()
    choose(question.answer)
    press('study-check')
    fireEvent.click(await screen.findByTestId('study-guessed'))
    await waitFor(() => expect(screen.getByTestId('study-returns').textContent).toMatch(/Counted as a guess, returns on 15\sDec\s2026/))
    expect(await states()).toMatchObject([{ questionId: question.id, step: 0, asked: 1, due: '2026-12-15' }])
    expect(await studyRepo.answers(db, me, TODAY)).toMatchObject([{ result: 'guessed' }])
    expect(screen.queryByTestId('study-guessed')).toBeNull()
  })

  it('a wrong question comes again at the end, uncounted, then the result lists it', async () => {
    await patchSetting(db, 'study', { newPerDay: 0 })
    const a = await own({ prompt: 'First', answer: 'A', wrong: ['X'] })
    const b = await own({ prompt: 'Second', answer: 'B', wrong: ['Y'] })
    for (const q of [a, b]) await studyRepo.record(db, me, q, 'wrong', '2026-12-10')
    await render('/study/session')
    const first = await current()
    press('study-unknown')
    expect(await screen.findByTestId('study-result')).toHaveAttribute('data-state', 'wrong')
    expect(screen.queryByTestId('study-guessed')).toBeNull()
    press('study-next')
    const second = await current()
    expect(second.id).not.toBe(first.id)
    choose(second.answer)
    press('study-check')
    await screen.findByTestId('study-result')
    press('study-next')
    expect((await current()).id).toBe(first.id)
    expect(screen.getByText('Once more')).toBeInTheDocument()
    choose(first.answer)
    press('study-check')
    expect(await screen.findByTestId('study-returns')).toHaveTextContent('Repeats are not counted')
    press('study-next')
    expect(await screen.findByTestId('study-finished')).toHaveTextContent('1 of 2 right at the first try')
    expect(screen.getByTestId('study-finished')).toHaveTextContent('That was all for today.')
    expect(screen.getByRole('region', { name: 'To look at again' })).toHaveTextContent(first.prompt)
    expect(await studyRepo.answers(db, me, TODAY)).toHaveLength(2)
    press('study-leave')
    expect(await screen.findByTestId('study-hero')).toHaveTextContent('Done for today')
  })

  it('a card without choices shows its answer first, then asks whether it was known', async () => {
    const card = await own({ prompt: 'Card', answer: 'The back', wrong: [] })
    await render('/study/session?practice=1&show=own')
    expect((await current()).id).toBe(card.id)
    expect(screen.queryByText('The back')).toBeNull()
    press('study-show')
    expect(await screen.findByText('The back')).toBeInTheDocument()
    press('study-knew')
    expect(await screen.findByTestId('study-finished')).toHaveTextContent('1 of 1 right')
    expect(await states()).toMatchObject([{ questionId: card.id, asked: 1, right: 1 }])
  })

  it('arrow keys choose, and an empty set says so', async () => {
    const { unmount } = await render('/study/session')
    await current()
    const radios = screen.getAllByRole('radio')
    radios[0]!.focus()
    fireEvent.keyDown(radios[0]!, { key: 'ArrowDown' })
    expect(screen.getAllByRole('radio')[1]).toBeChecked()
    unmount()
    await render('/study/session?practice=1&show=weak')
    expect(await screen.findByTestId('study-nothing')).toHaveTextContent('No questions to practise')
  })

  it('a failed save keeps the question open and says so', async () => {
    vi.spyOn(studyRepo, 'record').mockRejectedValueOnce(new Error('disk'))
    await render('/study/session')
    const question = await current()
    choose(question.answer)
    press('study-check')
    await waitFor(() => expect(useToastStore.getState().toasts.at(-1)?.message).toBe('This could not be saved. Try again.'))
    expect(screen.queryByTestId('study-result')).toBeNull()
    expect(screen.getByTestId('study-check')).toBeEnabled()
  })
})

describe('the question bank', () => {
  it('filters by subject, searches, and grows in steps', async () => {
    await render('/study/questions')
    expect(await screen.findByTestId('study-count')).toHaveTextContent(`${BANK.length} questions`)
    expect(screen.getAllByTestId('study-question-row')).toHaveLength(50)
    press('study-more-rows')
    expect(screen.getAllByTestId('study-question-row')).toHaveLength(100)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz' } })
    expect(await screen.findByText('No question found')).toBeInTheDocument()
  })

  it('opens a question with the right answer marked, and takes it out and back', async () => {
    await render('/study/questions/col-001')
    const detail = await screen.findByTestId('study-detail')
    const right = within(detail).getAllByRole('listitem').filter((li) => li.textContent?.includes('Right answer'))
    expect(right).toHaveLength(1)
    expect(right[0]).toHaveTextContent(BANK.find((q) => q.id === 'col-001')!.answer)
    press('study-hide')
    await waitFor(() => expect(screen.getByTestId('study-detail-state')).toHaveTextContent('Taken out'))
    expect((await states())[0]).toMatchObject({ questionId: 'col-001', hidden: true })
    press('study-hide')
    await waitFor(() => expect(screen.getByTestId('study-detail-state')).toHaveTextContent('Not asked yet'))
  })

  it('adds an own question, and names what is missing first', async () => {
    await render('/study/questions/new?category=gmdss')
    fireEvent.click(await screen.findByTestId('study-form-save'))
    expect(await screen.findByText('Write the question')).toBeInTheDocument()
    expect(screen.getByText('Write the right answer')).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('study-form-prompt'), { target: { value: 'Which channel?' } })
    fireEvent.change(screen.getByTestId('study-form-answer'), { target: { value: '16' } })
    fireEvent.change(screen.getByTestId('study-form-wrong-1'), { target: { value: ' 16 ' } })
    press('study-form-save')
    expect(await screen.findByText('This answer is already there. Write another one.')).toBeInTheDocument()
    fireEvent.change(screen.getByTestId('study-form-wrong-1'), { target: { value: '70' } })
    press('study-form-save')
    expect(await screen.findByTestId('study-detail')).toHaveTextContent('Which channel?')
    expect(await studyRepo.questions(db, me)).toMatchObject([{ category: 'gmdss', prompt: 'Which channel?', answer: '16', wrong: ['70'], own: true }])
  })

  it('edits, deletes and brings back an own question with its progress', async () => {
    const mine = await own()
    await studyRepo.record(db, me, mine, 'right', TODAY)
    await render(`/study/questions/${mine.id}`)
    fireEvent.click(await screen.findByTestId('study-edit'))
    fireEvent.change(await screen.findByTestId('study-form-prompt'), { target: { value: 'Changed question' } })
    press('study-form-save')
    expect(await screen.findByTestId('study-detail')).toHaveTextContent('Changed question')
    press('study-delete')
    await waitFor(async () => expect(await studyRepo.questions(db, me)).toEqual([]))
    const toast = useToastStore.getState().toasts.at(-1)!
    expect(toast.message).toBe('Question deleted')
    toast.action!.onAction()
    await waitFor(async () => expect(await studyRepo.questions(db, me)).toHaveLength(1))
    expect(await states()).toMatchObject([{ questionId: mine.id, asked: 1 }])
  })

  it('the app’s own questions cannot be edited or deleted', async () => {
    await render('/study/questions/nav-001/edit')
    expect(await screen.findByTestId('study-detail')).toBeInTheDocument()
    expect(screen.queryByTestId('study-edit')).toBeNull()
    expect(screen.queryByTestId('study-delete')).toBeNull()
  })
})

describe('Home card', () => {
  it('invites at first, then counts what is left today', async () => {
    const { unmount } = await render('/home')
    expect(await screen.findByTestId('home-study')).toHaveAttribute('data-state', 'start')
    unmount()
    await studyRepo.record(db, me, { id: 'nav-001', category: 'navigation' }, 'wrong', '2026-12-13')
    await render('/home')
    const card = await screen.findByTestId('home-study')
    expect(card).toHaveTextContent('11questions left today')
    expect(card).toHaveTextContent('1 to repeat, 10 new')
    fireEvent.click(card)
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/study'))
  })
})
