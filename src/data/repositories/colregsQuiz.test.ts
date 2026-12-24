import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import { topicProgress } from '@/domain/colregs/quiz'
import { makeTestDb, seedPerson } from '@/test/utils'

import { addQuizAnswer, listQuizAnswers } from './colregsQuiz'

let db: SqlJsDatabase
let me: string

beforeEach(async () => {
  db = await makeTestDb()
  me = (await seedPerson(db)).id
})
afterEach(() => db.close())

describe('answers of the picture quiz', () => {
  it('keeps them in the order they were given, also within one moment', async () => {
    const at = () => '2026-12-24T10:00:00.000Z'
    const day = '2026-12-24'
    await addQuizAnswer(db, me, { topic: 'lights', item: 'lights:trawl', right: false, day }, at)
    await addQuizAnswer(db, me, { topic: 'lights', item: 'lights:trawl', right: true, day }, at)
    await addQuizAnswer(db, me, { topic: 'lights', item: 'lights:trawl', right: true, day }, at)
    const answers = await listQuizAnswers(db, me)
    expect(answers.map((a) => a.right)).toEqual([false, true, true])
    expect(topicProgress(answers).find((t) => t.topic === 'lights')).toMatchObject({ known: 1, learning: 0 })
  })

  it('does not count a topic it does not know, and leaves its row alone', async () => {
    await db.run("INSERT INTO colregs_answer (id, person_id, day, topic, item, was_right, created_at, updated_at) VALUES ('x', ?, '2026-12-24', 'buoys', 'buoys:north', 1, 't', 't')", [me])
    expect(await listQuizAnswers(db, me)).toEqual([])
    expect(await db.query('SELECT id FROM colregs_answer')).toEqual([{ id: 'x' }])
  })
})
