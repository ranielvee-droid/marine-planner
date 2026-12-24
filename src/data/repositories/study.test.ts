import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { makeTestDb, seedPerson } from '@/test/utils'

import { changeStudyAnswer, deleteOwnQuestion, listOwnQuestions, listStudyAnswers, listStudyStates, recordStudyAnswer, restoreOwnQuestion, saveOwnQuestion, setStudyHidden } from './study'

let db: SqlJsDatabase
let me: string
beforeEach(async () => {
  db = await makeTestDb()
  me = (await seedPerson(db)).id
})
afterEach(() => db.close())

const NAV = { id: 'nav-001', category: 'navigation' as const }
const own = { category: 'cargo' as const, prompt: ' What is TML? ', answer: 'Transportable moisture limit', wrong: ['Total mass loaded'] }

describe('study answers', () => {
  it('moves a question on and logs the answer, in one step', async () => {
    await recordStudyAnswer(db, me, NAV, 'right', '2026-12-20')
    const second = await recordStudyAnswer(db, me, NAV, 'right', '2026-12-22')
    expect(second.state).toMatchObject({ step: 2, due: '2026-12-27', asked: 2, right: 2, first: '2026-12-20' })
    expect(await listStudyStates(db, me)).toEqual([second.state])
    expect(await listStudyAnswers(db, me, '2026-12-21')).toEqual([{ category: 'navigation', day: '2026-12-22', result: 'right' }])
  })

  it('turns the answer just given into a guess without counting it twice', async () => {
    await recordStudyAnswer(db, me, NAV, 'right', '2026-12-20')
    const answer = await recordStudyAnswer(db, me, NAV, 'right', '2026-12-22')
    const guess = await changeStudyAnswer(db, me, answer, 'guessed')
    expect(guess.state).toMatchObject({ step: 1, due: '2026-12-24', asked: 2, right: 2 })
    expect(await listStudyStates(db, me)).toEqual([guess.state])
    expect((await listStudyAnswers(db, me, '2026-12-01')).map((a) => a.result)).toEqual(['right', 'guessed'])
    await expect(changeStudyAnswer(db, me, { ...answer, id: 'gone' }, 'wrong')).rejects.toThrow()
  })

  it('takes a question out and brings it back with its progress', async () => {
    await recordStudyAnswer(db, me, NAV, 'right', '2026-12-20')
    expect(await setStudyHidden(db, me, NAV.id, true, '2026-12-21')).toMatchObject({ hidden: true, step: 1 })
    expect(await setStudyHidden(db, me, NAV.id, false, '2026-12-21')).toMatchObject({ hidden: false, step: 1, due: '2026-12-22' })
    expect(await setStudyHidden(db, me, 'col-001', true, '2026-12-21')).toMatchObject({ hidden: true, asked: 0 })
    expect(await listStudyStates(db, me)).toHaveLength(2)
  })
})

describe('own questions', () => {
  it('saves, changes and keeps the progress', async () => {
    const saved = await saveOwnQuestion(db, me, { ...own, explanation: '  ' })
    expect(saved).toMatchObject({ prompt: 'What is TML?', explanation: null, own: true, figure: null })
    await recordStudyAnswer(db, me, saved, 'right', '2026-12-20')
    const card = await saveOwnQuestion(db, me, { ...own, id: saved.id, wrong: [], reference: 'IMSBC Code' })
    expect(await listOwnQuestions(db, me)).toEqual([card])
    expect(card).toMatchObject({ id: saved.id, wrong: [], reference: 'IMSBC Code' })
    expect((await listStudyStates(db, me))[0]).toMatchObject({ questionId: saved.id, asked: 1 })
  })

  it('refuses an empty question, equal choices and more than four', async () => {
    await expect(saveOwnQuestion(db, me, { ...own, prompt: ' ' })).rejects.toThrow()
    await expect(saveOwnQuestion(db, me, { ...own, wrong: ['transportable moisture limit'] })).rejects.toThrow()
    await expect(saveOwnQuestion(db, me, { ...own, wrong: ['a', 'b', 'c', 'd'] })).rejects.toThrow()
    await expect(saveOwnQuestion(db, me, { ...own, id: 'gone' })).rejects.toThrow()
  })

  it('comes back after Undo as it was; its answers stay in the charts', async () => {
    const saved = await saveOwnQuestion(db, me, own)
    const { state } = await recordStudyAnswer(db, me, saved, 'wrong', '2026-12-20')
    const deleted = await deleteOwnQuestion(db, me, saved.id)
    expect(await listOwnQuestions(db, me)).toEqual([])
    expect(await listStudyStates(db, me)).toEqual([])
    expect(await listStudyAnswers(db, me, '2026-12-01')).toHaveLength(1)
    await restoreOwnQuestion(db, deleted)
    expect(await listOwnQuestions(db, me)).toEqual([saved])
    expect(await listStudyStates(db, me)).toEqual([state])
  })

  it('shows a question with unreadable choices as a card', async () => {
    const saved = await saveOwnQuestion(db, me, own)
    await db.run("UPDATE study_question SET wrong_json = '{oops' WHERE id = ?", [saved.id])
    expect((await listOwnQuestions(db, me))[0]).toMatchObject({ answer: own.answer, wrong: [] })
  })
})
