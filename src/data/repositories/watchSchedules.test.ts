import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { ValidationError } from '@/domain/errors'
import { makeTestDb, seedAssignment } from '@/test/utils'
import {
  blocksForPattern,
  deleteWatchSchedule,
  getWatchScheduleForAssignment,
  isWithinBlocks,
  parseBlocksJson,
  presetBlocks,
  upsertWatchSchedule,
  watchSchedulesRepo,
} from './watchSchedules'

let db: SqlJsDatabase

beforeEach(async () => {
  db = await makeTestDb()
})
afterEach(async () => {
  await db.close()
})

describe('presets', () => {
  it('give two four-hour blocks per day', () => {
    expect(presetBlocks('4-8')).toEqual([{ startMin: 240, endMin: 480 }, { startMin: 960, endMin: 1200 }])
    expect(presetBlocks('8-12')).toEqual([{ startMin: 480, endMin: 720 }, { startMin: 1200, endMin: 1440 }])
    expect(presetBlocks('12-4')).toEqual([{ startMin: 0, endMin: 240 }, { startMin: 720, endMin: 960 }])
    for (const preset of ['4-8', '8-12', '12-4'] as const) {
      expect(presetBlocks(preset).reduce((sum, b) => sum + (b.endMin - b.startMin), 0)).toBe(480)
    }
  })

  it('blocksForPattern fills presets, empties none and keeps custom', () => {
    expect(blocksForPattern('8-12')).toEqual(presetBlocks('8-12'))
    expect(blocksForPattern('none', [{ startMin: 0, endMin: 60 }])).toEqual([])
    expect(blocksForPattern('custom', [{ startMin: 0, endMin: 60 }])).toEqual([{ startMin: 0, endMin: 60 }])
    expect(blocksForPattern('custom')).toEqual([])
  })

  it('isWithinBlocks treats the end as exclusive', () => {
    const blocks = presetBlocks('4-8')
    expect(isWithinBlocks(blocks, 240)).toBe(true)
    expect(isWithinBlocks(blocks, 479)).toBe(true)
    expect(isWithinBlocks(blocks, 480)).toBe(false)
    expect(isWithinBlocks(blocks, 0)).toBe(false)
    expect(isWithinBlocks([], 100)).toBe(false)
  })
})

describe('watchSchedulesRepo', () => {
  it('upserts one schedule per contract', async () => {
    const a = await seedAssignment(db)
    expect(await getWatchScheduleForAssignment(db, a.id)).toBeNull()
    const created = await upsertWatchSchedule(db, { assignmentId: a.id, pattern: '4-8' })
    expect(created).toMatchObject({ assignmentId: a.id, pattern: '4-8', blocks: presetBlocks('4-8') })
    const replaced = await upsertWatchSchedule(db, { assignmentId: a.id, pattern: 'custom', blocks: [{ startMin: 0, endMin: 360 }] })
    expect(replaced.id).toBe(created.id)
    expect(replaced.blocks).toEqual([{ startMin: 0, endMin: 360 }])
    expect(await db.query('SELECT COUNT(*) AS c FROM watch_schedule')).toEqual([{ c: 1 }])
    const stored = await getWatchScheduleForAssignment(db, a.id)
    expect(stored).toEqual(replaced)
    expect(await db.query('SELECT blocks_json FROM watch_schedule')).toEqual([{ blocks_json: '[{"startMin":0,"endMin":360}]' }])
  })

  it('rejects invalid patterns and overlapping blocks', async () => {
    const a = await seedAssignment(db)
    await expect(upsertWatchSchedule(db, { assignmentId: a.id, pattern: 'dogwatch' as never })).rejects.toBeInstanceOf(ValidationError)
    await expect(
      upsertWatchSchedule(db, { assignmentId: a.id, pattern: 'custom', blocks: [{ startMin: 0, endMin: 300 }, { startMin: 200, endMin: 400 }] }),
    ).rejects.toBeInstanceOf(ValidationError)
    await expect(upsertWatchSchedule(db, { assignmentId: a.id, pattern: 'custom', blocks: [{ startMin: 10, endMin: 10 }] })).rejects.toBeInstanceOf(ValidationError)
    await expect(upsertWatchSchedule(db, { assignmentId: 'ghost', pattern: 'none' })).rejects.toThrow(/FOREIGN KEY/)
  })

  it('reads unreadable stored blocks as empty instead of failing', async () => {
    const a = await seedAssignment(db)
    await db.run("INSERT INTO watch_schedule (id, assignment_id, pattern, blocks_json, created_at, updated_at) VALUES ('w1', ?, 'weird', '{bad json', 't', 't')", [a.id])
    const schedule = await getWatchScheduleForAssignment(db, a.id)
    expect(schedule).toMatchObject({ id: 'w1', pattern: 'custom', blocks: [] })
    expect(parseBlocksJson('[{"startMin":0,"endMin":2000}]')).toEqual([])
    expect(parseBlocksJson(null)).toEqual([])
  })

  it('deletes', async () => {
    const a = await seedAssignment(db)
    const s = await watchSchedulesRepo.upsert(db, { assignmentId: a.id, pattern: 'none' })
    expect(s.blocks).toEqual([])
    expect(await deleteWatchSchedule(db, s.id)).toBe(true)
    expect(await deleteWatchSchedule(db, s.id)).toBe(false)
  })
})
