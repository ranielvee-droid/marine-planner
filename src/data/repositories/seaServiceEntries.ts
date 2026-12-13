/**
 * `sea_service_entry` repository: manual sea service (time served before the app, or on ships not
 * entered as contracts). Contracts (`ship_assignment`) are the other source; `domain/seaService.ts`
 * merges both.
 */
import { NotFoundError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type SeaServiceEntryInput, type SeaServiceEntryPatch, seaServiceEntryInputSchema, seaServiceEntryPatchSchema } from '@/domain/schemas'
import type { SeaServiceEntry, SeaServiceEntryRow } from '@/domain/types'
import { type Executor, asNumberOrNull, asText, asTextOrNull, buildUpdate, validateWith, withTransaction } from './_shared'

export type { SeaServiceEntryInput, SeaServiceEntryPatch } from '@/domain/schemas'

const SELECT =
  'SELECT id, person_id, vessel_name, vessel_type, flag, company, grt, kw, rank, sign_on_date, sign_off_date, notes, created_at, updated_at FROM sea_service_entry'
/** Newest sign-on first; undated entries last. */
const ORDER = 'ORDER BY (sign_on_date IS NULL) ASC, sign_on_date DESC, created_at DESC, rowid DESC'

export function rowToSeaServiceEntry(row: SeaServiceEntryRow): SeaServiceEntry {
  return {
    id: row.id,
    personId: row.person_id,
    vesselName: asText(row.vessel_name),
    vesselType: asTextOrNull(row.vessel_type),
    flag: asTextOrNull(row.flag),
    company: asTextOrNull(row.company),
    grt: asNumberOrNull(row.grt),
    kw: asNumberOrNull(row.kw),
    rank: asText(row.rank),
    signOnDate: asTextOrNull(row.sign_on_date),
    signOffDate: asTextOrNull(row.sign_off_date),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function seaServiceEntryToRow(e: SeaServiceEntry): SeaServiceEntryRow {
  return {
    id: e.id,
    person_id: e.personId,
    vessel_name: e.vesselName,
    vessel_type: e.vesselType,
    flag: e.flag,
    company: e.company,
    grt: e.grt,
    kw: e.kw,
    rank: e.rank,
    sign_on_date: e.signOnDate,
    sign_off_date: e.signOffDate,
    notes: e.notes,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  }
}

export async function listSeaServiceEntries(db: Executor, personId: string): Promise<SeaServiceEntry[]> {
  const rows = await db.query<SeaServiceEntryRow>(`${SELECT} WHERE person_id = ? ${ORDER}`, [personId])
  return rows.map(rowToSeaServiceEntry)
}

export async function getSeaServiceEntry(db: Executor, id: string): Promise<SeaServiceEntry | null> {
  const rows = await db.query<SeaServiceEntryRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToSeaServiceEntry(row) : null
}

export async function requireSeaServiceEntry(db: Executor, id: string): Promise<SeaServiceEntry> {
  const entry = await getSeaServiceEntry(db, id)
  if (!entry) throw new NotFoundError('sea_service_entry', id)
  return entry
}

export async function createSeaServiceEntry(db: Executor, input: SeaServiceEntryInput): Promise<SeaServiceEntry> {
  const data = validateWith(seaServiceEntryInputSchema, input, 'sea service entry')
  const now = nowIso()
  const entry: SeaServiceEntry = {
    id: newId(),
    personId: data.personId,
    vesselName: data.vesselName ?? '',
    vesselType: data.vesselType ?? null,
    flag: data.flag ?? null,
    company: data.company ?? null,
    grt: data.grt ?? null,
    kw: data.kw ?? null,
    rank: data.rank ?? '',
    signOnDate: data.signOnDate ?? null,
    signOffDate: data.signOffDate ?? null,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
  const row = seaServiceEntryToRow(entry)
  const names = Object.keys(row)
  await db.run(
    `INSERT INTO sea_service_entry (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
    names.map((name) => row[name as keyof SeaServiceEntryRow]),
  )
  return entry
}

export async function updateSeaServiceEntry(db: Executor, id: string, patch: SeaServiceEntryPatch): Promise<SeaServiceEntry> {
  const data = validateWith(seaServiceEntryPatchSchema, patch, 'sea service entry')
  return withTransaction(db, async (tx) => {
    const update = buildUpdate({
      table: 'sea_service_entry',
      set: {
        vessel_name: data.vesselName,
        vessel_type: data.vesselType,
        flag: data.flag,
        company: data.company,
        grt: data.grt,
        kw: data.kw,
        rank: data.rank,
        sign_on_date: data.signOnDate,
        sign_off_date: data.signOffDate,
        notes: data.notes,
        updated_at: nowIso(),
      },
      whereValue: id,
    })
    if (!update) return requireSeaServiceEntry(tx, id)
    const result = await tx.run(update.sql, update.params)
    if (result.changes === 0) throw new NotFoundError('sea_service_entry', id)
    return requireSeaServiceEntry(tx, id)
  })
}

export async function deleteSeaServiceEntry(db: Executor, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM sea_service_entry WHERE id = ?', [id])
  return result.changes > 0
}

export const seaServiceEntriesRepo = {
  list: listSeaServiceEntries,
  get: getSeaServiceEntry,
  require: requireSeaServiceEntry,
  create: createSeaServiceEntry,
  update: updateSeaServiceEntry,
  delete: deleteSeaServiceEntry,
}
