/**
 * `defect` repository (Phase 3, lead interpretation 3). A defect belongs to a ship and may name
 * the equipment (`lsaItemId`) and the checklist line that found it (`checklistRecordItemId`). It
 * stays open until closed with a date and a note. Deleting the equipment or the checklist record
 * keeps the defect and clears the link. Photos: `attachment` rows (owner_table 'defect', kind
 * 'photo'); a defect found on a checklist shows the line's photo as well.
 */
import { AppError, NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type CloseDefectInput, type DefectInput, type DefectPatch, closeDefectInputSchema, defectInputSchema, defectPatchSchema } from '@/domain/schemas'
import type { Defect, DefectRow, Ymd } from '@/domain/types'
import { compareYmd } from '@/domain/ymd'
import { type Executor, asText, asTextOrNull, buildUpdate, insertRow, validateWith, withTransaction } from './_shared'

export type { CloseDefectInput, DefectInput, DefectPatch } from '@/domain/schemas'

const COLUMNS = 'id, ship_id, lsa_item_id, checklist_record_item_id, opened_date, description, closed_date, closing_note, created_at, updated_at'
const SELECT = `SELECT ${COLUMNS} FROM defect`
/** Open first, then newest opened first. */
const ORDER = 'ORDER BY (closed_date IS NOT NULL) ASC, opened_date DESC, created_at DESC, rowid DESC'

export function rowToDefect(row: DefectRow): Defect {
  return {
    id: row.id,
    shipId: row.ship_id,
    lsaItemId: asTextOrNull(row.lsa_item_id),
    checklistRecordItemId: asTextOrNull(row.checklist_record_item_id),
    openedDate: asText(row.opened_date),
    description: asText(row.description),
    closedDate: asTextOrNull(row.closed_date),
    closingNote: asTextOrNull(row.closing_note),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function defectToRow(d: Defect): DefectRow {
  return {
    id: d.id,
    ship_id: d.shipId,
    lsa_item_id: d.lsaItemId,
    checklist_record_item_id: d.checklistRecordItemId,
    opened_date: d.openedDate,
    description: d.description,
    closed_date: d.closedDate,
    closing_note: d.closingNote,
    created_at: d.createdAt,
    updated_at: d.updatedAt,
  }
}

/** The linked equipment must exist on the same ship. */
export async function checkLsaItemOnShip(tx: Executor, lsaItemId: string | null | undefined, shipId: string, what = 'defect'): Promise<void> {
  if (lsaItemId === undefined || lsaItemId === null) return
  const rows = await tx.query<{ ship_id: string }>('SELECT ship_id FROM lsa_item WHERE id = ?', [lsaItemId])
  if (!rows[0]) throw new ValidationError(`Invalid ${what}`, ['lsaItemId: no such equipment'])
  if (rows[0].ship_id !== shipId) throw new ValidationError(`Invalid ${what}`, ['lsaItemId: belongs to another ship'])
}

async function checkRecordItemOnShip(tx: Executor, recordItemId: string | null | undefined, shipId: string): Promise<void> {
  if (recordItemId === undefined || recordItemId === null) return
  const rows = await tx.query<{ ship_id: string }>('SELECT ship_id FROM checklist_record_item WHERE id = ?', [recordItemId])
  if (!rows[0]) throw new ValidationError('Invalid defect', ['checklistRecordItemId: no such checklist line'])
  if (rows[0].ship_id !== shipId) throw new ValidationError('Invalid defect', ['checklistRecordItemId: belongs to another ship'])
}

function checkDates(opened: Ymd, closed: Ymd | null | undefined): void {
  if (closed && compareYmd(closed, opened) < 0) throw new ValidationError('Invalid defect', ['closedDate: before the date it was opened'])
}

export type DefectStatusFilter = 'open' | 'closed' | 'all'

export interface ListDefectsOptions {
  status?: DefectStatusFilter
  lsaItemId?: string
}

/** A ship's defects: open first, newest first. Default: all. */
export async function listDefects(db: Executor, shipId: string, options: ListDefectsOptions = {}): Promise<Defect[]> {
  const where = ['ship_id = ?']
  const params: string[] = [shipId]
  if (options.status === 'open') where.push('closed_date IS NULL')
  if (options.status === 'closed') where.push('closed_date IS NOT NULL')
  if (options.lsaItemId) {
    where.push('lsa_item_id = ?')
    params.push(options.lsaItemId)
  }
  const rows = await db.query<DefectRow>(`${SELECT} WHERE ${where.join(' AND ')} ${ORDER}`, params)
  return rows.map(rowToDefect)
}

/** Defects raised from one checklist record. */
export async function listDefectsForRecord(db: Executor, recordId: string): Promise<Defect[]> {
  const rows = await db.query<DefectRow>(
    `${SELECT} WHERE checklist_record_item_id IN (SELECT id FROM checklist_record_item WHERE record_id = ?) ${ORDER}`,
    [recordId],
  )
  return rows.map(rowToDefect)
}

export async function countOpenDefects(db: Executor, shipId: string): Promise<number> {
  const rows = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM defect WHERE ship_id = ? AND closed_date IS NULL', [shipId])
  return Number(rows[0]?.n ?? 0)
}

export async function getDefect(db: Executor, id: string): Promise<Defect | null> {
  const rows = await db.query<DefectRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToDefect(row) : null
}

export async function requireDefect(db: Executor, id: string): Promise<Defect> {
  const defect = await getDefect(db, id)
  if (!defect) throw new NotFoundError('defect', id)
  return defect
}

/** Builds an open defect (no I/O). */
export function buildDefect(input: DefectInput, now: string = nowIso()): Defect {
  const data = validateWith(defectInputSchema, input, 'defect')
  return {
    id: newId(),
    shipId: data.shipId,
    lsaItemId: data.lsaItemId ?? null,
    checklistRecordItemId: data.checklistRecordItemId ?? null,
    openedDate: data.openedDate,
    description: data.description,
    closedDate: null,
    closingNote: null,
    createdAt: now,
    updatedAt: now,
  }
}

/** Inserts a built defect after checking its links (inside the caller's transaction). */
export async function insertDefect(tx: Executor, defect: Defect): Promise<void> {
  await checkLsaItemOnShip(tx, defect.lsaItemId, defect.shipId)
  await checkRecordItemOnShip(tx, defect.checklistRecordItemId, defect.shipId)
  await insertRow(tx, 'defect', defectToRow(defect))
}

/** Opens a defect. Links must be on the same ship. Throws `ValidationError`. */
export async function createDefect(db: Executor, input: DefectInput): Promise<Defect> {
  const defect = buildDefect(input)
  await withTransaction(db, async (tx) => {
    const ship = await tx.query('SELECT 1 AS x FROM ship WHERE id = ?', [defect.shipId])
    if (ship.length === 0) throw new NotFoundError('ship', defect.shipId)
    await insertDefect(tx, defect)
  })
  return defect
}

/** Partial patch. A closed date may not be before the opening date. */
export async function updateDefect(db: Executor, id: string, patch: DefectPatch): Promise<Defect> {
  const data = validateWith(defectPatchSchema, patch, 'defect')
  return withTransaction(db, async (tx) => {
    const current = await requireDefect(tx, id)
    await checkLsaItemOnShip(tx, data.lsaItemId, current.shipId)
    checkDates(data.openedDate ?? current.openedDate, data.closedDate === undefined ? current.closedDate : data.closedDate)
    const update = buildUpdate({
      table: 'defect',
      set: {
        lsa_item_id: data.lsaItemId,
        opened_date: data.openedDate,
        description: data.description,
        closed_date: data.closedDate,
        closing_note: data.closingNote,
        updated_at: nowIso(),
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireDefect(tx, id)
  })
}

/**
 * Closes an open defect with the date and how it was put right. Closing one already closed is
 * `AppError('conflict')`; a closing date before the opening date is a `ValidationError`.
 */
export async function closeDefect(db: Executor, id: string, input: CloseDefectInput): Promise<Defect> {
  const data = validateWith(closeDefectInputSchema, input, 'defect closing')
  return withTransaction(db, async (tx) => {
    const current = await requireDefect(tx, id)
    if (current.closedDate) throw new AppError('conflict', `defect ${id} is already closed`, { id, closedDate: current.closedDate })
    checkDates(current.openedDate, data.closedDate)
    await tx.run('UPDATE defect SET closed_date = ?, closing_note = ?, updated_at = ? WHERE id = ?', [data.closedDate, data.closingNote, nowIso(), id])
    return requireDefect(tx, id)
  })
}

/** Opens a closed defect again (clears the closing date and note). */
export async function reopenDefect(db: Executor, id: string): Promise<Defect> {
  return withTransaction(db, async (tx) => {
    await requireDefect(tx, id)
    await tx.run('UPDATE defect SET closed_date = NULL, closing_note = NULL, updated_at = ? WHERE id = ?', [nowIso(), id])
    return requireDefect(tx, id)
  })
}

/** Deletes a defect and its photo metadata. Prefer `deleteDefectAndFiles` from `@/data/attachments`. */
export async function deleteDefect(db: Executor, id: string): Promise<{ deleted: boolean; attachmentIds: string[] }> {
  return withTransaction(db, async (tx) => {
    const photos = await tx.query<{ id: string }>("SELECT id FROM attachment WHERE owner_table = 'defect' AND owner_id = ?", [id])
    await tx.run("DELETE FROM attachment WHERE owner_table = 'defect' AND owner_id = ?", [id])
    const result = await tx.run('DELETE FROM defect WHERE id = ?', [id])
    return { deleted: result.changes > 0, attachmentIds: photos.map((p) => p.id) }
  })
}

export const defectsRepo = {
  list: listDefects,
  listForRecord: listDefectsForRecord,
  countOpen: countOpenDefects,
  get: getDefect,
  require: requireDefect,
  create: createDefect,
  update: updateDefect,
  close: closeDefect,
  reopen: reopenDefect,
  delete: deleteDefect,
}
