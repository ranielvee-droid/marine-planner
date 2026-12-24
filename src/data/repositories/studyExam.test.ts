import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SqlJsDatabase } from '@/data/db/sqljs'
import type { ExamItem } from '@/domain/studyExam'
import { makeTestDb, seedPerson } from '@/test/utils'

import { type NewExam, deleteExam, finishExam, listExams, restoreExam, saveExamItems, startExam } from './studyExam'

const T0 = Date.UTC(2026, 11, 24, 8)
const item = (questionId: string, over: Partial<ExamItem> = {}): ExamItem => ({ questionId, category: 'navigation', picked: null, marked: false, right: null, ...over })
const paper = (over: Partial<NewExam> = {}): NewExam => ({ kind: 'short', category: null, seed: 42, passMark: 70, minutes: 45, day: '2026-12-24', startedAt: T0, items: [item('nav-001'), item('nav-002')], ...over })
let db: SqlJsDatabase
let me: string

beforeEach(async () => {
  db = await makeTestDb()
  me = (await seedPerson(db)).id
})
afterEach(() => db.close())

describe('mock exams', () => {
  it('starts, keeps the answers, and is handed in once', async () => {
    const exam = await startExam(db, me, paper())
    expect(await listExams(db, me)).toEqual([{ ...paper(), id: exam.id, finishedAt: null }])
    await saveExamItems(db, me, exam.id, [item('nav-001', { picked: '093°', marked: true }), item('nav-002')])
    const [saved] = await listExams(db, me)
    expect(saved!.items[0]).toMatchObject({ picked: '093°', marked: true })
    const marked = { ...saved!, finishedAt: T0 + 60_000, items: saved!.items.map((i) => ({ ...i, right: i.picked !== null })) }
    await finishExam(db, me, marked)
    expect(await listExams(db, me)).toEqual([marked])
    await expect(finishExam(db, me, marked)).rejects.toThrow()
    await expect(saveExamItems(db, me, exam.id, [])).rejects.toThrow()
    await expect(finishExam(db, me, { ...marked, finishedAt: null })).rejects.toThrow('not marked')
  })

  it('never runs two papers at once: the second start gives the first one back', async () => {
    const first = await startExam(db, me, paper())
    const again = await startExam(db, me, paper({ kind: 'full', startedAt: T0 + 1 }))
    expect(again).toEqual(first)
    expect(await listExams(db, me)).toHaveLength(1)
    await expect(db.run("INSERT INTO study_exam SELECT 'x', person_id, kind, category, seed, pass_mark, minutes, day, started_at, finished_at, items_json, created_at, updated_at FROM study_exam")).rejects.toThrow()
  })

  it('a running paper that cannot be read does not block a new one', async () => {
    const broken = await startExam(db, me, paper())
    await db.run('UPDATE study_exam SET items_json = ? WHERE id = ?', ['{', broken.id])
    expect(await listExams(db, me)).toEqual([])
    const next = await startExam(db, me, paper())
    expect((await listExams(db, me)).map((e) => e.id)).toEqual([next.id])
  })

  it('lists the newest first; delete can be taken back', async () => {
    const ids: string[] = []
    for (const n of [0, 1, 2]) {
      const exam = await startExam(db, me, paper({ startedAt: T0 + n * 60_000 }))
      await finishExam(db, me, { ...exam, finishedAt: exam.startedAt })
      ids.unshift(exam.id)
    }
    expect((await listExams(db, me)).map((e) => e.id)).toEqual(ids)
    const row = await deleteExam(db, me, ids[1]!)
    expect(await listExams(db, me)).toHaveLength(2)
    await restoreExam(db, row)
    expect((await listExams(db, me)).map((e) => e.id)).toEqual(ids)
    await expect(deleteExam(db, 'someone-else', ids[0]!)).rejects.toThrow()
  })
})
