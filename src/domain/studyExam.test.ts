import { describe, expect, it } from 'vitest'

import { type StudyCategory, type StudyQuestion, type StudyState, STUDY_CATEGORIES } from './study'
import { type StudyExam, EXAM_SIZE, composeExam, emptyItems, examEnd, examMinutes, examPool, examScore, examTimeLeft, markExam, runningExam } from './studyExam'

const q = (id: string, category: StudyCategory, over: Partial<StudyQuestion> = {}): StudyQuestion => ({ id, category, prompt: id, answer: `${id} right`, wrong: ['a', 'b', 'c'], explanation: null, reference: null, figure: null, own: false, ...over })
const BANK = STUDY_CATEGORIES.flatMap((c) => Array.from({ length: 25 }, (_, i) => q(`${c}-${i}`, c)))
const T0 = Date.UTC(2026, 11, 24, 8)
const MIN = 60_000
const exam = (over: Partial<StudyExam> = {}): StudyExam => ({ id: 'e1', kind: 'full', category: null, seed: 1, passMark: 70, minutes: 90, day: '2026-12-24', startedAt: T0, finishedAt: null, items: [], ...over })
const byId = new Map(BANK.map((x) => [x.id, x]))

describe('a paper', () => {
  it('takes the same number from every subject, in the order of the subjects, without repeats', () => {
    for (const [kind, each] of [['full', 10], ['short', 5]] as const) {
      const paper = composeExam(BANK, kind, null, [], 7)
      expect(paper).toHaveLength(EXAM_SIZE[kind])
      expect(new Set(paper.map((x) => x.id)).size).toBe(EXAM_SIZE[kind])
      expect(paper.map((x) => x.category)).toEqual(STUDY_CATEGORIES.flatMap((c) => Array.from({ length: each }, () => c)))
    }
  })

  it('one subject: 20 questions of it, and none without a subject', () => {
    const paper = composeExam(BANK, 'subject', 'cargo', [], 7)
    expect(paper).toHaveLength(20)
    expect(paper.every((x) => x.category === 'cargo')).toBe(true)
    expect(composeExam(BANK, 'subject', null, [], 7)).toEqual([])
  })

  it('is the same for the same seed and another one for the next', () => {
    const ids = (seed: number) => composeExam(BANK, 'short', null, [], seed).map((x) => x.id)
    expect(ids(1)).toEqual(ids(1))
    expect(ids(1)).not.toEqual(ids(2))
  })

  it('takes questions of earlier papers last, the longest ago first', () => {
    const first = composeExam(BANK, 'full', null, [], 1)
    const a = exam({ items: emptyItems(first) })
    const second = composeExam(BANK, 'full', null, [a], 2)
    expect(second.filter((x) => first.includes(x))).toEqual([])
    const b = exam({ id: 'e2', startedAt: T0 + MIN, items: emptyItems(second) })
    // 5 of 25 are left in each subject; the other 5 must come from the older paper.
    const third = composeExam(BANK, 'full', null, [b, a], 3)
    expect(third.filter((x) => first.includes(x))).toHaveLength(30)
    expect(third.filter((x) => second.includes(x))).toEqual([])
  })

  it('leaves out cards and questions taken out, and gives what a small subject has', () => {
    const hidden: StudyState = { questionId: 'cargo-0', step: 0, due: '2026-12-24', first: '2026-12-24', last: '2026-12-24', asked: 0, right: 0, hidden: true }
    const pool = examPool([q('card', 'cargo', { wrong: [] }), ...BANK], new Map([['cargo-0', hidden]]))
    expect(pool.map((x) => x.id)).not.toContain('card')
    expect(pool.map((x) => x.id)).not.toContain('cargo-0')
    const small = pool.filter((x) => x.category !== 'gmdss' || x.id === 'gmdss-1')
    expect(composeExam(small, 'full', null, [], 1)).toHaveLength(51)
    expect(examMinutes(51)).toBe(77)
    expect(examMinutes(60)).toBe(90)
  })
})

describe('the clock', () => {
  it('runs from the start and never gives more than the whole time', () => {
    const e = exam()
    expect(examTimeLeft(e, T0)).toBe(90 * MIN)
    expect(examTimeLeft(e, T0 + 30 * MIN)).toBe(60 * MIN)
    expect(examTimeLeft(e, T0 + 500 * MIN)).toBe(0)
    expect(examTimeLeft(e, T0 - 500 * MIN)).toBe(90 * MIN)
  })
})

describe('marking', () => {
  const items = emptyItems(BANK.slice(0, 10)).map((i, n) => ({ ...i, picked: n < 7 ? `${i.questionId} right` : n < 9 ? 'a' : null }))

  it('counts right, wrong and not answered, and passes at the pass mark', () => {
    const marked = markExam(exam({ items }), byId, T0 + 41.2 * MIN)
    const score = examScore(marked)
    expect(score).toMatchObject({ right: 7, wrong: 2, open: 1, total: 10, percent: 70, passed: true, usedMinutes: 42, timeUp: false })
    expect(score.parts).toEqual([{ category: 'navigation', right: 7, wrong: 2, open: 1, total: 10 }])
    expect(examScore({ ...marked, passMark: 75 }).passed).toBe(false)
  })

  it('never rounds up to a pass', () => {
    // 41 of 59 = 69.49 %, 2 of 3 = 66.67 %
    const three = exam({ passMark: 67, items: items.slice(5, 8).map((i) => ({ ...i })) })
    expect(examScore(markExam(three, byId, T0))).toMatchObject({ right: 2, total: 3, percent: 66, passed: false })
  })

  it('a paper found after its time ends at its time', () => {
    const e = exam({ items })
    const marked = markExam(e, byId, T0 + 3000 * MIN)
    expect(marked.finishedAt).toBe(examEnd(e))
    expect(examScore(marked)).toMatchObject({ usedMinutes: 90, timeUp: true })
    expect(markExam(e, byId, T0 - MIN).finishedAt).toBe(T0)
  })

  it('leaves out a question that no longer exists, and an empty paper never passes', () => {
    const gone = [...items, { questionId: 'gone', category: 'cargo' as const, picked: 'x', marked: false, right: null }]
    expect(markExam(exam({ items: gone }), byId, T0).items).toHaveLength(10)
    expect(examScore(exam({ passMark: 0 }))).toMatchObject({ percent: 0, passed: false, total: 0 })
  })

  it('finds the paper that runs', () => {
    expect(runningExam([exam({ finishedAt: T0 })])).toBeNull()
    expect(runningExam([exam({ finishedAt: T0 }), exam({ id: 'e2' })])?.id).toBe('e2')
  })
})
