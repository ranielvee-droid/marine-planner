/** The COLREGs screens: the way in, the quiz and its record, the simulator, the radar, the lights and the signals. */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { colregsQuizRepo } from '@/data/repositories'
import { useToastStore } from '@/design/components'
import { QUIZ_ITEMS } from '@/domain/colregs/quiz'
import { makeTestDb, renderWithProviders, seedAssignment } from '@/test/utils'

import { ColregsEntry } from '../ColregsEntry'
import EncounterScreen from '../EncounterScreen'
import FogScreen from '../FogScreen'
import HubScreen from '../HubScreen'
import LightsScreen from '../LightsScreen'
import QuizScreen from '../QuizScreen'
import RulesScreen from '../RulesScreen'
import SoundsScreen from '../SoundsScreen'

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
const render = (route: string) =>
  renderWithProviders(at(<HubScreen />), {
    db,
    route,
    routes: [
      { path: '/study', element: at(<ColregsEntry />) },
      { path: '/study/colregs', element: at(<HubScreen />) },
      { path: '/study/colregs/quiz', element: at(<QuizScreen />) },
      { path: '/study/colregs/encounter', element: at(<EncounterScreen />) },
      { path: '/study/colregs/fog', element: at(<FogScreen />) },
      { path: '/study/colregs/lights', element: at(<LightsScreen />) },
      { path: '/study/colregs/lights/:vessel', element: at(<LightsScreen />) },
      { path: '/study/colregs/sounds', element: at(<SoundsScreen />) },
      { path: '/study/colregs/rules', element: at(<RulesScreen />) },
      { path: '/study/colregs/rules/:rule', element: at(<RulesScreen />) },
    ],
  })
const press = (id: string) => fireEvent.click(screen.getByTestId(id))
/** A row of a list: the button inside it. */
const openRow = (id: string) => fireEvent.click(within(screen.getByTestId(id)).getByRole('button'))
const where = () => screen.getByTestId('where').textContent
const stored = () => colregsQuizRepo.list(db, me)

beforeEach(async () => {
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

describe('the way in', () => {
  it('opens the module from exam study, and from there every tool, Part and topic', async () => {
    await render('/study')
    await screen.findByTestId('study-colregs')
    openRow('study-colregs')
    expect(await screen.findByTestId('colregs-hero')).toBeInTheDocument()
    expect(screen.queryByTestId('colregs-known')).toBeNull()
    for (const id of ['encounter', 'lights', 'fog', 'sounds', 'part-A', 'part-annex', 'topic-fog']) expect(screen.getByTestId(`colregs-${id}`)).toBeInTheDocument()
    expect(screen.getByTestId('colregs-part-B1')).toHaveTextContent('Rules 4 to 10')
    expect(screen.getByTestId('colregs-part-B3')).toHaveTextContent('Rule 19')
    expect(screen.getByTestId('colregs-part-annex')).toHaveTextContent('Annexes I to IV')
  })
})

describe('the quiz', () => {
  const answer = async (id: 'quiz-check' | 'quiz-unknown'): Promise<boolean> => {
    if (id === 'quiz-check') fireEvent.click(screen.getAllByRole('radio')[0]!)
    press(id)
    const reason = await screen.findByTestId('quiz-reason')
    return within(reason).getByTestId('study-result').dataset.state === 'right'
  }

  it('asks ten pictures, explains each, stores every answer and shows how the topics stand', async () => {
    await render('/study/colregs/quiz')
    const items: string[] = []
    let right = 0
    for (let i = 0; i < 10; i++) {
      const quiz = await screen.findByTestId('quiz')
      items.push(quiz.dataset.item!)
      expect(screen.queryByTestId('quiz-reason')).toBeNull()
      expect(screen.getByTestId('quiz-check')).toBeDisabled()
      if (await answer(i === 3 ? 'quiz-unknown' : 'quiz-check')) right++
      else expect(screen.getByTestId('study-choices').querySelector('[data-mark="right"]')).not.toBeNull()
      press('quiz-next')
    }
    expect(await screen.findByTestId('quiz-finished')).toHaveTextContent(`${right} of 10 right`)
    const answers = await stored()
    expect(answers.map((a) => a.item)).toEqual(items)
    expect(answers.filter((a) => a.right)).toHaveLength(right)
    expect(answers[3]!.right).toBe(false)
    expect(screen.getByTestId('quiz-progress').children).toHaveLength(6)
    press('quiz-again')
    expect((await screen.findByTestId('quiz')).dataset.item).toBeTruthy()
  }, 20_000)

  it('asks one topic only when told so, and ignores a topic it does not know', async () => {
    await render('/study/colregs/quiz?topic=fog')
    expect(QUIZ_ITEMS.fog).toContain((await screen.findByTestId('quiz')).dataset.item)
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    cleanup()
    await render('/study/colregs/quiz?topic=buoys')
    expect(await screen.findByTestId('quiz')).toBeInTheDocument()
  })

  it('keeps the question when the answer cannot be stored', async () => {
    await render('/study/colregs/quiz?topic=giveWay')
    await screen.findByTestId('quiz')
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const run = vi.spyOn(db, 'run').mockRejectedValueOnce(new Error('disk full'))
    fireEvent.click(screen.getAllByRole('radio')[0]!)
    press('quiz-check')
    await waitFor(() => expect(useToastStore.getState().toasts.at(-1)?.message).toMatch(/could not be saved/))
    expect(screen.queryByTestId('quiz-reason')).toBeNull()
    run.mockRestore()
    press('quiz-check')
    expect(await screen.findByTestId('quiz-reason')).toBeInTheDocument()
    expect(await stored()).toHaveLength(1)
  })

  it('leads from the reason to the Rule', async () => {
    await render('/study/colregs/quiz?topic=fog')
    await screen.findByTestId('quiz')
    await answer('quiz-check')
    press('quiz-rule')
    expect(await screen.findByTestId('rule-card')).toHaveTextContent('Rule 19')
    expect(where()).toBe('/study/colregs/rules/19')
  })
})

describe('the simulator', () => {
  it('says who gives way for each kind of meeting', async () => {
    await render('/study/colregs/encounter?meet=crossingPort')
    expect(await screen.findByTestId('encounter-verdict')).toHaveTextContent('You hold on, she gives way')
    fireEvent.click(within(screen.getByTestId('encounter-presets')).getByRole('radio', { name: /Head-on/ }))
    expect(screen.getByTestId('encounter-verdict')).toHaveTextContent('Both of you turn to starboard')
    fireEvent.click(within(screen.getByTestId('encounter-presets')).getByRole('radio', { name: /You overtake/ }))
    expect(screen.getByTestId('encounter-verdict')).toHaveTextContent('keep clear of her')
  })

  it('changes the meeting with the sliders, and finds a collision course again', async () => {
    await render('/study/colregs/encounter')
    expect(await screen.findByTestId('encounter-risk')).toHaveTextContent('Risk of collision')
    fireEvent.change(within(screen.getByTestId('encounter-course')).queryByRole('slider') ?? screen.getByTestId('encounter-course'), { target: { value: '60' } })
    expect(screen.getByTestId('encounter-risk')).toHaveTextContent('No risk of collision')
    press('encounter-collide')
    expect(screen.getByTestId('encounter-risk')).toHaveTextContent('Risk of collision')
  })
})

describe('the time slider', () => {
  it('reaches the very end, also where that is no whole step', async () => {
    await render('/study/colregs/encounter?meet=crossingStarboard')
    fireEvent.click(within(await screen.findByTestId('encounter-policy')).getByRole('radio', { name: 'Nobody acts' }))
    const scrub = screen.getByTestId<HTMLInputElement>('player-scrub')
    const last = Math.floor(Number(scrub.max) / Number(scrub.step)) * Number(scrub.step)
    fireEvent.change(scrub, { target: { value: String(last) } })
    expect(screen.getByTestId('player')).toHaveAttribute('data-state', 'ended')
    expect(screen.getByTestId('encounter-caption')).toHaveTextContent('Collision')
  })
})

describe('the radar', () => {
  it('names the turn to avoid for each sector of Rule 19', async () => {
    await render('/study/colregs/fog')
    expect(await screen.findByTestId('fog-verdict')).toBeInTheDocument()
    const places = within(screen.getByTestId('fog-places'))
    for (const [place, words, sector] of [
      ['Port bow', 'Do not turn to port', 'forward'],
      ['Starboard bow', 'Do not turn to port', 'forward'],
      ['Starboard quarter', 'Turn away, to port', 'starboardAft'],
      ['Port quarter', 'Turn away, to starboard', 'portAft'],
      ['Astern', 'to either side', 'astern'],
    ] as const) {
      fireEvent.click(places.getByRole('radio', { name: place }))
      expect(screen.getByTestId('fog-verdict')).toHaveTextContent(words)
      expect(screen.getByTestId('radar')).toHaveAttribute('data-sector', sector)
    }
  })
})

describe('lights and signals', () => {
  it('shows only the lights whose arc reaches the eye', async () => {
    await render('/study/colregs/lights/power')
    const seen = await screen.findByTestId('lights-seen')
    const slider = screen.getByTestId('lights-aspect')
    const input = within(slider).queryByRole('slider') ?? slider
    fireEvent.change(input, { target: { value: '180' } })
    expect(seen).toHaveTextContent(/right astern/)
    expect(seen).not.toHaveTextContent(/red|green/)
    fireEvent.change(input, { target: { value: '45' } })
    expect(seen).toHaveTextContent(/green/)
    expect(seen).not.toHaveTextContent(/red/)
  })

  it('opens the vessel of the address, and keeps working with one it does not know', async () => {
    await render('/study/colregs/lights/nuc')
    expect(await screen.findByTestId('lights-viewer')).toHaveTextContent('Not under command')
    cleanup()
    await render('/study/colregs/lights/submarine')
    expect(await screen.findByTestId('lights-list')).toBeInTheDocument()
  })

  it('shows a signal without sound where the device has none', async () => {
    await render('/study/colregs/sounds')
    fireEvent.click(await screen.findByTestId('signal-doubt'))
    expect(screen.getByTestId('sounds-name')).toHaveTextContent(/doubt/)
    act(() => press('sounds-play'))
    expect(screen.getByTestId('sounds-play')).toBeInTheDocument()
  })
})

describe('the Rules', () => {
  it('finds a card by word and turns to the next', async () => {
    await render('/study/colregs/rules')
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'narrow' } })
    await waitFor(() => expect(screen.queryByTestId('rule-row-1')).toBeNull())
    openRow('rule-row-9')
    expect(await screen.findByTestId('rule-card')).toHaveTextContent('Rule 9')
    press('rule-after')
    await waitFor(() => expect(screen.getByTestId('rule-card')).toHaveTextContent('Rule 10'))
  })
})
