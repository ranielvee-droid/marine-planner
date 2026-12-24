import { describe, expect, it } from 'vitest'

import { type StudyQuestion, type StudyState, SESSION_SIZE, applyAnswer, categoryTotals, choicesOf, dayTotals, daysUntilReturn, isWeak, masteryOf, planToday, sessionPractice, sessionToday } from './study'

const q = (id: string, over: Partial<StudyQuestion> = {}): StudyQuestion => ({ id, category: 'navigation', prompt: 'Q', answer: 'a', wrong: ['b', 'c', 'd'], explanation: null, reference: null, figure: null, own: false, ...over })
const s = (questionId: string, over: Partial<StudyState> = {}): StudyState => ({ questionId, step: 1, due: '2026-12-24', first: '2026-12-01', last: '2026-12-20', asked: 1, right: 1, hidden: false, ...over })
const states = (...list: StudyState[]) => new Map(list.map((x) => [x.questionId, x]))
const TODAY = '2026-12-24'

describe('when a question returns', () => {
  it('waits longer after each right answer in a row, up to half a year', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(daysUntilReturn)).toEqual([1, 2, 5, 10, 21, 45, 90, 180, 180])
    let state: StudyState | null = null
    let day = '2026-01-01'
    const dues: string[] = []
    for (let i = 0; i < 5; i++) {
      state = applyAnswer('x', state, 'right', day)
      day = state.due
      dues.push(day)
    }
    expect(dues).toEqual(['2026-01-03', '2026-01-08', '2026-01-18', '2026-02-08', '2026-03-25'])
    expect(masteryOf(state)).toBe('known')
  })

  it('comes back the next day after a wrong answer, from the start', () => {
    expect(applyAnswer('x', s('x', { step: 5, asked: 6, right: 6 }), 'wrong', TODAY)).toMatchObject({ step: 0, due: '2026-12-25', asked: 7, right: 6, first: '2026-12-01', last: TODAY })
  })

  it('keeps its step after a guess that was right', () => {
    expect(applyAnswer('x', s('x', { step: 3 }), 'guessed', TODAY)).toMatchObject({ step: 3, due: '2027-01-03', right: 2 })
    expect(applyAnswer('x', null, 'guessed', TODAY)).toMatchObject({ step: 0, due: '2026-12-25', first: TODAY })
  })

  it('keeps its place when practised early and right, and starts again when wrong', () => {
    const early = s('x', { step: 4, due: '2027-01-10' })
    expect(applyAnswer('x', early, 'right', TODAY)).toMatchObject({ step: 4, due: '2027-01-10', asked: 2, right: 2 })
    expect(applyAnswer('x', early, 'wrong', TODAY)).toMatchObject({ step: 0, due: '2026-12-25' })
  })

  it('takes a question that was only hidden before as new', () => {
    expect(applyAnswer('x', s('x', { step: 0, asked: 0, right: 0, first: '2026-11-01', due: '2026-12-30' }), 'right', TODAY)).toMatchObject({ first: TODAY, step: 1, due: '2026-12-26' })
  })
})

describe('what there is to do today', () => {
  const bank = [q('n1'), q('n2'), q('n3'), q('c1', { category: 'cargo' }), q('c2', { category: 'cargo' }), q('own', { category: 'gmdss', own: true })]

  it('puts repeats first, the longest wait first, then new ones: own, then one of each subject in turn', () => {
    const plan = planToday(bank, states(s('n1', { due: '2026-12-24' }), s('c1', { due: '2026-12-20' })), TODAY, 3)
    expect(plan.due.map((x) => x.id)).toEqual(['c1', 'n1'])
    expect(plan.fresh.map((x) => x.id)).toEqual(['own', 'n2', 'c2'])
  })

  it('counts new questions already asked today, and leaves hidden ones out', () => {
    const plan = planToday(bank, states(s('n1', { first: TODAY, last: TODAY, due: '2026-12-26' }), s('own', { hidden: true })), TODAY, 2)
    expect(plan.startedToday).toBe(1)
    expect(plan.fresh.map((x) => x.id)).toEqual(['n2'])
    expect(plan.nextDue).toBe('2026-12-26')
    expect(planToday(bank, new Map(), TODAY, 0).fresh).toEqual([])
  })

  it('keeps a session short', () => {
    const many = Array.from({ length: 50 }, (_, i) => q(`n${i}`))
    const plan = planToday(many, states(...many.slice(0, 15).map((x) => s(x.id))), TODAY, 30)
    const session = sessionToday(plan, 1)
    expect(session).toHaveLength(SESSION_SIZE)
    expect(session.slice(0, 15).every((x) => plan.due.includes(x))).toBe(true)
    expect(sessionToday(plan, 1)).toEqual(session)
  })

  it('practises what is due, then what is new, then the least sure', () => {
    const list = [q('sure'), q('new'), q('late'), q('shaky'), q('off')]
    const st = states(s('sure', { step: 6, due: '2027-03-01' }), s('late', { due: '2026-12-01' }), s('shaky', { step: 0, due: '2026-12-25' }), s('off', { hidden: true }))
    expect(sessionPractice(list, st, TODAY, 7).map((x) => x.id)).toEqual(['late', 'new', 'shaky', 'sure'])
  })
})

describe('the choices', () => {
  it('stand from small to large when they are figures of one unit', () => {
    expect(choicesOf(q('x', { answer: '4,000 t', wrong: ['6,250 t', '3,600 t', '5,000 t'] }), 5)).toEqual(['3,600 t', '4,000 t', '5,000 t', '6,250 t'])
    expect(choicesOf(q('x', { answer: '093°', wrong: ['097°', '091°', '095°'] }), 5)).toEqual(['091°', '093°', '095°', '097°'])
  })

  it('are mixed otherwise, the same way for the same session', () => {
    const texts = q('x', { answer: 'Red', wrong: ['White', 'Green', 'Blue'] })
    const orders = new Set(Array.from({ length: 30 }, (_, seed) => choicesOf(texts, seed).join()))
    expect(orders.size).toBeGreaterThan(8)
    expect(choicesOf(texts, 3)).toEqual(choicesOf(texts, 3))
    expect([...choicesOf(texts, 3)].sort()).toEqual(['Blue', 'Green', 'Red', 'White'])
  })
})

describe('progress', () => {
  it('adds up the answers of each day, a right guess as right', () => {
    const line = (day: string, result: 'right' | 'wrong' | 'guessed') => ({ category: 'cargo' as const, day, result })
    expect(dayTotals([line('2026-12-24', 'right'), line('2026-12-24', 'guessed'), line('2026-12-22', 'wrong'), line('2026-12-01', 'right')], TODAY, 3)).toEqual([
      { day: '2026-12-22', right: 0, wrong: 1 },
      { day: '2026-12-23', right: 0, wrong: 0 },
      { day: '2026-12-24', right: 2, wrong: 0 },
    ])
  })

  it('counts known, learning and new questions of each subject', () => {
    const list = [q('a'), q('b'), q('c'), q('d')]
    const st = states(s('a', { step: 4 }), s('b', { step: 3 }), s('d', { hidden: true }))
    const [nav] = categoryTotals(list, st, [{ category: 'navigation', day: '2026-12-10', result: 'wrong' }, { category: 'navigation', day: '2026-11-01', result: 'right' }], '2026-11-25')
    expect(nav).toEqual({ category: 'navigation', known: 1, learning: 1, fresh: 1, total: 3, answered: 1, right: 0 })
  })

  it('calls a question often wrong from three answers with one in three wrong', () => {
    expect(isWeak(s('x', { asked: 2, right: 0 }))).toBe(false)
    expect(isWeak(s('x', { asked: 3, right: 2 }))).toBe(true)
    expect(isWeak(s('x', { asked: 4, right: 3 }))).toBe(false)
    expect(isWeak(s('x', { asked: 6, right: 3, step: 4 }))).toBe(false)
  })
})
