import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { tryParseJson } from '@/domain/json'
import { type WatchScheduleInput, watchBlocksSchema, watchScheduleInputSchema } from '@/domain/schemas'
import { WATCH_PATTERNS, type WatchBlock, type WatchPattern, type WatchSchedule, type WatchScheduleRow } from '@/domain/types'
import { type Executor, validateWith, withTransaction } from './_shared'

export type { WatchScheduleInput } from '@/domain/schemas'

export type WatchPreset = Extract<WatchPattern, '4-8' | '8-12' | '12-4'>
export const WATCH_PRESETS: readonly WatchPreset[] = ['4-8', '8-12', '12-4']

export function isWatchPreset(pattern: string): pattern is WatchPreset {
  return (WATCH_PRESETS as readonly string[]).includes(pattern)
}

export function isWatchPattern(value: unknown): value is WatchPattern {
  return typeof value === 'string' && (WATCH_PATTERNS as readonly string[]).includes(value)
}

/** The two daily blocks of a traditional 4-on/8-off watch, in minutes from midnight. */
export function presetBlocks(preset: WatchPreset): WatchBlock[] {
  switch (preset) {
    case '4-8':
      return [
        { startMin: 4 * 60, endMin: 8 * 60 },
        { startMin: 16 * 60, endMin: 20 * 60 },
      ]
    case '8-12':
      return [
        { startMin: 8 * 60, endMin: 12 * 60 },
        { startMin: 20 * 60, endMin: 24 * 60 },
      ]
    case '12-4':
      return [
        { startMin: 0, endMin: 4 * 60 },
        { startMin: 12 * 60, endMin: 16 * 60 },
      ]
  }
}

/** Blocks to store for a pattern: presets fill in their blocks, `none` has none, `custom` keeps what was given. */
export function blocksForPattern(pattern: WatchPattern, blocks?: WatchBlock[]): WatchBlock[] {
  if (pattern === 'none') return []
  if (isWatchPreset(pattern)) return blocks ?? presetBlocks(pattern)
  return blocks ?? []
}

/** True when `minuteOfDay` (0–1439) falls inside one of the blocks. */
export function isWithinBlocks(blocks: readonly WatchBlock[], minuteOfDay: number): boolean {
  return blocks.some((b) => minuteOfDay >= b.startMin && minuteOfDay < b.endMin)
}

/** Parses `blocks_json`; unreadable data yields no blocks instead of a crash. */
export function parseBlocksJson(json: string | null | undefined): WatchBlock[] {
  const parsed = tryParseJson(json)
  if (!parsed.ok) return []
  const result = watchBlocksSchema.safeParse(parsed.value)
  return result.success ? result.data : []
}

export function rowToWatchSchedule(row: WatchScheduleRow): WatchSchedule {
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    pattern: isWatchPattern(row.pattern) ? row.pattern : 'custom',
    blocks: parseBlocksJson(row.blocks_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function watchScheduleToRow(schedule: WatchSchedule): WatchScheduleRow {
  return {
    id: schedule.id,
    assignment_id: schedule.assignmentId,
    pattern: schedule.pattern,
    blocks_json: JSON.stringify(schedule.blocks),
    created_at: schedule.createdAt,
    updated_at: schedule.updatedAt,
  }
}

const SELECT = 'SELECT id, assignment_id, pattern, blocks_json, created_at, updated_at FROM watch_schedule'

export async function getWatchSchedule(db: Executor, id: string): Promise<WatchSchedule | null> {
  const rows = await db.query<WatchScheduleRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToWatchSchedule(row) : null
}

/** One schedule per contract; the newest wins if older data ever holds two. */
export async function getWatchScheduleForAssignment(db: Executor, assignmentId: string): Promise<WatchSchedule | null> {
  const rows = await db.query<WatchScheduleRow>(`${SELECT} WHERE assignment_id = ? ORDER BY updated_at DESC, created_at DESC LIMIT 1`, [
    assignmentId,
  ])
  const row = rows[0]
  return row ? rowToWatchSchedule(row) : null
}

/** Creates or replaces the contract's schedule. Preset patterns fill in their blocks. */
export async function upsertWatchSchedule(db: Executor, input: WatchScheduleInput): Promise<WatchSchedule> {
  const data = validateWith(watchScheduleInputSchema, input, 'watch schedule')
  const blocks = blocksForPattern(data.pattern, data.blocks)
  const blocksJson = JSON.stringify(blocks)
  return withTransaction(db, async (tx) => {
    const now = nowIso()
    const existing = await getWatchScheduleForAssignment(tx, data.assignmentId)
    if (existing) {
      await tx.run('UPDATE watch_schedule SET pattern = ?, blocks_json = ?, updated_at = ? WHERE id = ?', [data.pattern, blocksJson, now, existing.id])
      return { ...existing, pattern: data.pattern, blocks, updatedAt: now }
    }
    const schedule: WatchSchedule = { id: newId(), assignmentId: data.assignmentId, pattern: data.pattern, blocks, createdAt: now, updatedAt: now }
    await tx.run('INSERT INTO watch_schedule (id, assignment_id, pattern, blocks_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', [
      schedule.id,
      schedule.assignmentId,
      schedule.pattern,
      blocksJson,
      schedule.createdAt,
      schedule.updatedAt,
    ])
    return schedule
  })
}

export async function requireWatchSchedule(db: Executor, id: string): Promise<WatchSchedule> {
  const schedule = await getWatchSchedule(db, id)
  if (!schedule) throw new NotFoundError('watch_schedule', id)
  return schedule
}

export async function deleteWatchSchedule(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM watch_schedule WHERE id = ?', [id])
  return result.changes > 0
}

export async function deleteWatchScheduleForAssignment(db: Executor, assignmentId: string): Promise<number> {
  const result = await db.run('DELETE FROM watch_schedule WHERE assignment_id = ?', [assignmentId])
  return result.changes
}

export const watchSchedulesRepo = {
  get: getWatchSchedule,
  require: requireWatchSchedule,
  getForAssignment: getWatchScheduleForAssignment,
  upsert: upsertWatchSchedule,
  delete: deleteWatchSchedule,
  deleteForAssignment: deleteWatchScheduleForAssignment,
  presetBlocks,
  blocksForPattern,
  isWithinBlocks,
}
