/**
 * `nav_log` repository (schema v6): saved results of the navigation tools (sights, fixes and gyro error
 * checks), with their working steps, for the Navigation tab's log and its CSV and PDF exports.
 *
 * Writing validates strictly (zod). Reading is lenient: a hand-edited or damaged row is shown with safe
 * values (empty steps, no figures) instead of breaking the log.
 */
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { tryParseJson } from '@/domain/json'
import { type NavLogInput, navLogInputSchema, navLogStepSchema, navLogValueSchema } from '@/domain/schemas'
import { NAV_LOG_KINDS, type NavLogEntry, type NavLogKind, type NavLogRow, type NavLogStep, type NavLogValue } from '@/domain/types'
import { type Executor, asNumberOrNull, asText, asTextOrNull, insertRow, oneOf, validateWith, withTransaction } from './_shared'

export type { NavLogInput } from '@/domain/schemas'

const COLUMNS = 'id, person_id, assignment_id, kind, observed_at, lat, lon, body, inputs_json, results_json, steps_json, warnings_json, notes, created_at, updated_at'
const SELECT = `SELECT ${COLUMNS} FROM nav_log`
/** Newest observation first. */
const ORDER = 'ORDER BY observed_at DESC, created_at DESC, rowid DESC'

function parseObject(text: unknown): Record<string, unknown> {
  const parsed = tryParseJson(typeof text === 'string' ? text : null)
  return parsed.ok && parsed.value !== null && typeof parsed.value === 'object' && !Array.isArray(parsed.value) ? (parsed.value as Record<string, unknown>) : {}
}

function parseArray(text: unknown): unknown[] {
  const parsed = tryParseJson(typeof text === 'string' ? text : null)
  return parsed.ok && Array.isArray(parsed.value) ? parsed.value : []
}

function readResults(text: unknown): Record<string, NavLogValue> {
  const out: Record<string, NavLogValue> = {}
  for (const [key, value] of Object.entries(parseObject(text))) {
    const ok = navLogValueSchema.safeParse(value)
    if (ok.success) out[key] = ok.data
  }
  return out
}

function readSteps(text: unknown): NavLogStep[] {
  const out: NavLogStep[] = []
  for (const value of parseArray(text)) {
    const ok = navLogStepSchema.safeParse(value)
    if (ok.success) out.push(ok.data)
  }
  return out
}

function readCoordinate(value: unknown, limit: number): number | null {
  const n = asNumberOrNull(value)
  return n === null || Math.abs(n) > limit ? null : n
}

function readInstant(value: unknown, fallback: string): string {
  const text = asTextOrNull(value)
  const ms = text ? Date.parse(text) : Number.NaN
  return Number.isNaN(ms) ? fallback : new Date(ms).toISOString()
}

export function rowToNavLogEntry(row: NavLogRow): NavLogEntry {
  return {
    id: row.id,
    personId: asTextOrNull(row.person_id),
    assignmentId: asTextOrNull(row.assignment_id),
    kind: oneOf(NAV_LOG_KINDS, row.kind, 'sight'),
    observedAt: readInstant(row.observed_at, readInstant(row.created_at, new Date(0).toISOString())),
    lat: readCoordinate(row.lat, 90),
    lon: readCoordinate(row.lon, 180),
    body: asTextOrNull(row.body),
    inputs: parseObject(row.inputs_json),
    results: readResults(row.results_json),
    steps: readSteps(row.steps_json),
    warnings: parseArray(row.warnings_json).filter((w): w is string => typeof w === 'string'),
    notes: asTextOrNull(row.notes),
    createdAt: asText(row.created_at),
    updatedAt: asText(row.updated_at),
  }
}

export function navLogEntryToRow(e: NavLogEntry): NavLogRow {
  return {
    id: e.id,
    person_id: e.personId,
    assignment_id: e.assignmentId,
    kind: e.kind,
    observed_at: e.observedAt,
    lat: e.lat,
    lon: e.lon,
    body: e.body,
    inputs_json: JSON.stringify(e.inputs),
    results_json: JSON.stringify(e.results),
    steps_json: JSON.stringify(e.steps),
    warnings_json: JSON.stringify(e.warnings),
    notes: e.notes,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  }
}

/** `inputs` must survive JSON: a value JSON cannot hold (a function, a cycle, NaN) is refused here. */
function jsonSafe(inputs: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!inputs) return {}
  let text: string
  try {
    text = JSON.stringify(inputs)
  } catch {
    throw new ValidationError('Invalid navigation log entry', ['inputs: cannot be stored'])
  }
  if (text.length > 100_000) throw new ValidationError('Invalid navigation log entry', ['inputs: too large'])
  return JSON.parse(text) as Record<string, unknown>
}

export interface NavLogFilter {
  kind?: NavLogKind
  /** Only this person's entries (and the ones saved before a person existed). */
  personId?: string | null
  limit?: number
}

/** Saved results, newest observation first, optionally of one kind. */
export async function listNavLog(db: Executor, filter: NavLogFilter = {}): Promise<NavLogEntry[]> {
  const where: string[] = []
  const params: (string | number)[] = []
  if (filter.kind) {
    where.push('kind = ?')
    params.push(filter.kind)
  }
  if (filter.personId) {
    where.push('(person_id = ? OR person_id IS NULL)')
    params.push(filter.personId)
  }
  const limit = filter.limit && Number.isFinite(filter.limit) ? ` LIMIT ${Math.max(1, Math.min(5000, Math.trunc(filter.limit)))}` : ''
  const rows = await db.query<NavLogRow>(`${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ${ORDER}${limit}`, params)
  return rows.map(rowToNavLogEntry)
}

export async function getNavLogEntry(db: Executor, id: string): Promise<NavLogEntry | null> {
  const rows = await db.query<NavLogRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToNavLogEntry(row) : null
}

export async function requireNavLogEntry(db: Executor, id: string): Promise<NavLogEntry> {
  const entry = await getNavLogEntry(db, id)
  if (!entry) throw new NotFoundError('nav_log', id)
  return entry
}

/** A person or contract given must exist (the foreign keys would refuse it with a less useful error). */
async function checkOwners(tx: Executor, personId: string | null, assignmentId: string | null): Promise<void> {
  if (personId) {
    const rows = await tx.query<{ id: string }>('SELECT id FROM person WHERE id = ?', [personId])
    if (!rows[0]) throw new ValidationError('Invalid navigation log entry', ['personId: no such person'])
  }
  if (assignmentId) {
    const rows = await tx.query<{ person_id: string }>('SELECT person_id FROM ship_assignment WHERE id = ?', [assignmentId])
    const owner = rows[0]?.person_id
    if (owner === undefined) throw new ValidationError('Invalid navigation log entry', ['assignmentId: no such contract'])
    if (personId && owner !== personId) throw new ValidationError('Invalid navigation log entry', ['assignmentId: belongs to another person'])
  }
}

export async function createNavLogEntry(db: Executor, input: NavLogInput, now: () => string = nowIso): Promise<NavLogEntry> {
  const data = validateWith(navLogInputSchema, input, 'navigation log entry')
  const stamp = now()
  const entry: NavLogEntry = {
    id: newId(),
    personId: data.personId ?? null,
    assignmentId: data.assignmentId ?? null,
    kind: data.kind,
    observedAt: new Date(Date.parse(data.observedAt)).toISOString(),
    lat: data.lat ?? null,
    lon: data.lon ?? null,
    body: data.body ?? null,
    inputs: jsonSafe(data.inputs),
    results: data.results ?? {},
    steps: data.steps ?? [],
    warnings: data.warnings ?? [],
    notes: data.notes ?? null,
    createdAt: stamp,
    updatedAt: stamp,
  }
  await withTransaction(db, async (tx) => {
    await checkOwners(tx, entry.personId, entry.assignmentId)
    await insertRow(tx, 'nav_log', navLogEntryToRow(entry))
  })
  return entry
}

/** Notes are the only thing edited after saving: a result stays as it was computed. */
export async function updateNavLogNotes(db: Executor, id: string, notes: string | null, now: () => string = nowIso): Promise<NavLogEntry> {
  const text = notes === null ? null : notes.slice(0, 4000)
  const result = await db.run('UPDATE nav_log SET notes = ?, updated_at = ? WHERE id = ?', [text, now(), id])
  if (result.changes === 0) throw new NotFoundError('nav_log', id)
  return requireNavLogEntry(db, id)
}

export async function deleteNavLogEntry(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM nav_log WHERE id = ?', [id])
  return result.changes > 0
}

export const navLogRepo = {
  list: listNavLog,
  get: getNavLogEntry,
  require: requireNavLogEntry,
  create: createNavLogEntry,
  updateNotes: updateNavLogNotes,
  delete: deleteNavLogEntry,
}
