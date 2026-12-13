/**
 * `lsa_item` repository: the ship's LSA/FFA register (Phase 3 brief §6.2, lead interpretations 1–2).
 *
 * - An item belongs to a ship (`shipId`), has a category (lsa / ffa), a preset type or a custom
 *   label, a location, a quantity (counted types: one item per location), serial, make/model,
 *   manufacture date, a status override and notes. Its tracked dates are `lsa_due` rows.
 * - `createLsaItem` adds the preset's default dues (`dues: 'preset'`, the default) in the same
 *   transaction; pass `dues: 'none'` or your own drafts instead.
 * - The photo is an `attachment` row (owner_table 'lsa_item', kind 'photo'). `deleteLsaItem`
 *   removes its metadata and returns the ids; use `deleteLsaItemAndFiles` (`@/data/attachments`).
 *   Defects about the item survive (their link is cleared).
 */
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { type LsaDueDraft, type LsaItemInput, type LsaItemPatch, lsaItemInputSchema, lsaItemPatchSchema, lsaStatusOverrideSchema } from '@/domain/schemas'
import { getLsaPreset, isLsaPresetKey } from '@/domain/shipPresets'
import { type Attachment, type AttachmentRow, LSA_CATEGORIES, LSA_STATUS_OVERRIDES, type LsaCategory, type LsaDue, type LsaItem, type LsaItemRow, type LsaStatusOverride } from '@/domain/types'
import { rowToAttachment } from './attachments'
import { buildLsaDue, insertLsaDue, listLsaDues, listLsaDuesForShip, presetDueDrafts } from './lsaDues'
import { type Executor, asIntOrNull, asText, asTextOrNull, buildUpdate, insertRow, oneOf, validateWith, withTransaction } from './_shared'

export type { LsaItemInput, LsaItemPatch } from '@/domain/schemas'

const COLUMNS = 'id, ship_id, category, type_key, custom_type, location, quantity, serial_number, make_model, manufacture_date, status_override, notes, created_at, updated_at'
const SELECT = `SELECT ${COLUMNS} FROM lsa_item`

export function rowToLsaItem(row: LsaItemRow): LsaItem {
  return {
    id: row.id,
    shipId: row.ship_id,
    category: oneOf<LsaCategory>(LSA_CATEGORIES, row.category, 'lsa'),
    typeKey: asTextOrNull(row.type_key),
    customType: asTextOrNull(row.custom_type),
    location: asText(row.location),
    quantity: Math.max(0, asIntOrNull(row.quantity) ?? 0),
    serialNumber: asTextOrNull(row.serial_number),
    makeModel: asTextOrNull(row.make_model),
    manufactureDate: asTextOrNull(row.manufacture_date),
    statusOverride: oneOf<LsaStatusOverride>(LSA_STATUS_OVERRIDES, row.status_override, 'none'),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function lsaItemToRow(item: LsaItem): LsaItemRow {
  return {
    id: item.id,
    ship_id: item.shipId,
    category: item.category,
    type_key: item.typeKey,
    custom_type: item.customType,
    location: item.location,
    quantity: item.quantity,
    serial_number: item.serialNumber,
    make_model: item.makeModel,
    manufacture_date: item.manufactureDate,
    status_override: item.statusOverride,
    notes: item.notes,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  }
}

/** A known preset key, and a category that agrees with the preset's. */
function checkSemantics(data: Pick<LsaItemPatch, 'typeKey' | 'category'>): void {
  if (data.typeKey === undefined || data.typeKey === null) return
  if (!isLsaPresetKey(data.typeKey)) throw new ValidationError('Invalid LSA/FFA item', [`typeKey: unknown preset "${data.typeKey}" (use customType for your own types)`])
  const preset = getLsaPreset(data.typeKey)
  if (preset && data.category !== undefined && data.category !== preset.category) {
    throw new ValidationError('Invalid LSA/FFA item', [`category: "${data.typeKey}" is ${preset.category.toUpperCase()}`])
  }
}

/** Locations sort as people read them (accents and case ignored, numbers in order). */
const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

function registerOrder(a: LsaItem, b: LsaItem): number {
  if (a.category !== b.category) return a.category === 'lsa' ? -1 : 1
  return collator.compare(a.location, b.location) || a.createdAt.localeCompare(b.createdAt)
}

export interface ListLsaItemsOptions {
  category?: LsaCategory
}

/** A ship's register: LSA before FFA, then by location, then creation order. */
export async function listLsaItems(db: Executor, shipId: string, options: ListLsaItemsOptions = {}): Promise<LsaItem[]> {
  const rows = options.category
    ? await db.query<LsaItemRow>(`${SELECT} WHERE ship_id = ? AND category = ? ORDER BY created_at ASC, rowid ASC`, [shipId, options.category])
    : await db.query<LsaItemRow>(`${SELECT} WHERE ship_id = ? ORDER BY created_at ASC, rowid ASC`, [shipId])
  return rows.map(rowToLsaItem).sort(registerOrder)
}

export interface LsaItemWithDues {
  item: LsaItem
  dues: LsaDue[]
}

/** The register with each item's dues (two queries). */
export async function listLsaItemsWithDues(db: Executor, shipId: string, options: ListLsaItemsOptions = {}): Promise<LsaItemWithDues[]> {
  const [items, dues] = await Promise.all([listLsaItems(db, shipId, options), listLsaDuesForShip(db, shipId)])
  const byItem = new Map<string, LsaDue[]>()
  for (const due of dues) {
    const list = byItem.get(due.itemId) ?? []
    list.push(due)
    byItem.set(due.itemId, list)
  }
  for (const list of byItem.values()) list.sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt))
  return items.map((item) => ({ item, dues: byItem.get(item.id) ?? [] }))
}

export async function getLsaItem(db: Executor, id: string): Promise<LsaItem | null> {
  const rows = await db.query<LsaItemRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToLsaItem(row) : null
}

export async function requireLsaItem(db: Executor, id: string): Promise<LsaItem> {
  const item = await getLsaItem(db, id)
  if (!item) throw new NotFoundError('lsa_item', id)
  return item
}

/** One item with its dues, or null. */
export async function getLsaItemWithDues(db: Executor, id: string): Promise<LsaItemWithDues | null> {
  const item = await getLsaItem(db, id)
  return item ? { item, dues: await listLsaDues(db, id) } : null
}

export interface CreateLsaItemOptions {
  /** 'preset' (default): the preset's default dues; 'none'; or your own drafts. */
  dues?: 'preset' | 'none' | readonly LsaDueDraft[]
}

/**
 * Creates an item and its dues in one transaction. `category` follows the preset (custom types
 * default to 'lsa'); `quantity` defaults to 1. Throws `ValidationError` (bad input, unknown preset,
 * category that contradicts the preset) or `NotFoundError` (unknown ship).
 */
export async function createLsaItem(db: Executor, input: LsaItemInput, options: CreateLsaItemOptions = {}): Promise<LsaItemWithDues> {
  const data = validateWith(lsaItemInputSchema, input, 'LSA/FFA item')
  checkSemantics(data)
  const now = nowIso()
  const item: LsaItem = {
    id: newId(),
    shipId: data.shipId,
    category: getLsaPreset(data.typeKey)?.category ?? data.category ?? 'lsa',
    typeKey: data.typeKey ?? null,
    customType: data.customType ?? null,
    location: data.location ?? '',
    quantity: data.quantity ?? 1,
    serialNumber: data.serialNumber?.trim() ? data.serialNumber.trim() : null,
    makeModel: data.makeModel ?? null,
    manufactureDate: data.manufactureDate ?? null,
    statusOverride: data.statusOverride ?? 'none',
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
  const mode = options.dues ?? 'preset'
  const drafts = mode === 'preset' ? presetDueDrafts(item.typeKey) : mode === 'none' ? [] : mode
  const dues = drafts.map((draft, position) => buildLsaDue(draft, item, position, now))
  await withTransaction(db, async (tx) => {
    const ship = await tx.query('SELECT 1 AS x FROM ship WHERE id = ?', [item.shipId])
    if (ship.length === 0) throw new NotFoundError('ship', item.shipId)
    await insertRow(tx, 'lsa_item', lsaItemToRow(item))
    for (const due of dues) await insertLsaDue(tx, due)
  })
  return { item, dues }
}

/**
 * Partial patch (`undefined` = unchanged, `null` = cleared). A new preset type moves the item to
 * that preset's category; existing dues are kept as they are (add or delete dues separately).
 */
export async function updateLsaItem(db: Executor, id: string, patch: LsaItemPatch): Promise<LsaItem> {
  const data = validateWith(lsaItemPatchSchema, patch, 'LSA/FFA item')
  checkSemantics(data)
  return withTransaction(db, async (tx) => {
    const current = await requireLsaItem(tx, id)
    const presetCategory = data.typeKey ? getLsaPreset(data.typeKey)?.category : undefined
    const keptPreset = data.typeKey === undefined ? getLsaPreset(current.typeKey) : null
    if (keptPreset && data.category !== undefined && data.category !== keptPreset.category) {
      throw new ValidationError('Invalid LSA/FFA item', [`category: "${keptPreset.key}" is ${keptPreset.category.toUpperCase()}`])
    }
    const update = buildUpdate({
      table: 'lsa_item',
      set: {
        category: presetCategory ?? data.category,
        type_key: data.typeKey,
        custom_type: data.customType,
        location: data.location,
        quantity: data.quantity,
        serial_number: data.serialNumber === undefined ? undefined : data.serialNumber?.trim() ? data.serialNumber.trim() : null,
        make_model: data.makeModel,
        manufacture_date: data.manufactureDate,
        status_override: data.statusOverride,
        notes: data.notes,
        updated_at: nowIso(),
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireLsaItem(tx, id)
  })
}

/** Out of service / landed for service / back in service ('none'). */
export async function setLsaItemStatusOverride(db: Executor, id: string, override: LsaStatusOverride): Promise<LsaItem> {
  return updateLsaItem(db, id, { statusOverride: validateWith(lsaStatusOverrideSchema, override, 'status override') })
}

/** Distinct locations used on a ship, sorted (for the location picker). */
export async function listLsaLocations(db: Executor, shipId: string): Promise<string[]> {
  const rows = await db.query<{ location: string }>("SELECT DISTINCT location FROM lsa_item WHERE ship_id = ? AND location <> ''", [shipId])
  return rows.map((r) => r.location).sort((a, b) => collator.compare(a, b))
}

/** Serial numbers compare in any case and without spaces, dashes, dots or slashes (`ab-12 34` = `AB1234`). */
export function normalizeSerial(serial: string): string {
  return serial.normalize('NFKC').replace(/[\s\-./]+/g, '').toUpperCase()
}

/** Items on a ship whose serial matches `serial` however it is typed (case, spaces, dashes). */
export async function findLsaItemsBySerial(db: Executor, shipId: string, serial: string): Promise<LsaItem[]> {
  const wanted = normalizeSerial(serial)
  if (!wanted) return []
  const items = await listLsaItems(db, shipId)
  return items.filter((i) => i.serialNumber !== null && normalizeSerial(i.serialNumber) === wanted)
}

export async function countLsaItems(db: Executor, shipId: string): Promise<number> {
  const rows = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM lsa_item WHERE ship_id = ?', [shipId])
  return Number(rows[0]?.n ?? 0)
}

/** The item's photo rows (kind 'photo'), oldest first. */
export async function listLsaItemPhotos(db: Executor, id: string): Promise<Attachment[]> {
  const rows = await db.query<AttachmentRow>(
    "SELECT id, owner_table, owner_id, kind, file_name, mime, size_bytes, sha256, created_at FROM attachment WHERE owner_table = 'lsa_item' AND owner_id = ? ORDER BY created_at ASC, rowid ASC",
    [id],
  )
  return rows.map(rowToAttachment)
}

export interface DeleteWithAttachmentsResult {
  deleted: boolean
  /** Attachment rows removed with it; their files are the caller's to delete. */
  attachmentIds: string[]
}

/**
 * Deletes an item with its dues and service log, and its photo metadata, in one transaction.
 * Defects that mention it stay (link cleared). Prefer `deleteLsaItemAndFiles` from `@/data/attachments`.
 */
export async function deleteLsaItem(db: Executor, id: string): Promise<DeleteWithAttachmentsResult> {
  return withTransaction(db, async (tx) => {
    const photos = await tx.query<{ id: string }>("SELECT id FROM attachment WHERE owner_table = 'lsa_item' AND owner_id = ?", [id])
    await tx.run("DELETE FROM attachment WHERE owner_table = 'lsa_item' AND owner_id = ?", [id])
    const result = await tx.run('DELETE FROM lsa_item WHERE id = ?', [id])
    return { deleted: result.changes > 0, attachmentIds: photos.map((p) => p.id) }
  })
}

export const lsaItemsRepo = {
  list: listLsaItems,
  listWithDues: listLsaItemsWithDues,
  get: getLsaItem,
  require: requireLsaItem,
  getWithDues: getLsaItemWithDues,
  create: createLsaItem,
  update: updateLsaItem,
  setStatusOverride: setLsaItemStatusOverride,
  locations: listLsaLocations,
  findBySerial: findLsaItemsBySerial,
  count: countLsaItems,
  listPhotos: listLsaItemPhotos,
  delete: deleteLsaItem,
}
