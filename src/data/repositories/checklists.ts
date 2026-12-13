/**
 * Inspection checklists (Phase 3, lead interpretation 3): per-ship templates with ordered lines,
 * and dated records.
 *
 * - Templates belong to a ship. The four defaults (`domain/checklistTemplates.ts`) are created on
 *   first use (`ensureDefaultChecklistTemplates`: only when the ship has no template at all) or when
 *   the user asks (`loadDefaultChecklistTemplates`: adds the missing ones, optionally resets lines).
 *   After that they are ordinary rows: add, edit, delete and reorder lines freely.
 * - Running a checklist: `completeChecklistRecord` writes the record, every line's result (a
 *   snapshot of the line's text) and an open `defect` for each "Defect" result, in one transaction.
 *   Records keep the template title and line text, so editing or deleting the template later never
 *   changes a record. Deleting a record keeps its defects (link cleared).
 * - A started run can be kept as a draft (`saveChecklistDraft`) and resumed; saving the record
 *   clears it. `domain/checklistRun.ts` has the "All OK" fill and the progress count.
 * - Photos per line: `attachment` rows (owner_table 'checklist_record_item', kind 'photo'); use
 *   `completeChecklistRecordWithPhotos` in `@/data/attachments` to save them with the record.
 */
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import {
  type ChecklistRecordInput,
  type ChecklistTemplateInput,
  type ChecklistTemplateItemInput,
  type ChecklistTemplateItemPatch,
  type ChecklistTemplatePatch,
  checklistRecordInputSchema,
  checklistTemplateInputSchema,
  checklistTemplateItemInputSchema,
  checklistTemplateItemPatchSchema,
  checklistTemplatePatchSchema,
  hhmmSchema,
  ymdSchema,
} from '@/domain/schemas'
import { DEFAULT_CHECKLIST_TEMPLATES, type DefaultChecklistKey, type TextLookup, localizedDefault } from '@/domain/checklistTemplates'
import { isLsaPresetKey } from '@/domain/shipPresets'
import {
  CHECKLIST_FREQUENCIES,
  CHECKLIST_RESULTS,
  type ChecklistFrequency,
  type ChecklistRecord,
  type ChecklistRecordItem,
  type ChecklistRecordItemRow,
  type ChecklistRecordRow,
  type ChecklistResult,
  type ChecklistTemplate,
  type ChecklistTemplateItem,
  type ChecklistTemplateItemRow,
  type ChecklistTemplateRow,
  type Defect,
  LSA_CATEGORIES,
  type LsaCategory,
} from '@/domain/types'
import { buildDefect, checkLsaItemOnShip, insertDefect, listDefectsForRecord } from './defects'
import { assertPermutation, shipToday } from './lsaDues'
import { getSetting } from './settings'
import { type Executor, asIntOrNull, asText, asTextOrNull, buildUpdate, clampLimit, insertRow, oneOf, validateWith, withTransaction } from './_shared'
import { z } from 'zod'
import { clearDraft, loadDraft, saveDraft } from '@/data/autosave/drafts'
import { type ChecklistDraft, allOkAnswers, answersToRecordItems } from '@/domain/checklistRun'
import { checklistDraftSchema } from '@/domain/schemas'

export type {
  ChecklistRecordInput,
  ChecklistRecordItemInput,
  ChecklistTemplateInput,
  ChecklistTemplateItemInput,
  ChecklistTemplateItemPatch,
  ChecklistTemplatePatch,
} from '@/domain/schemas'

const TEMPLATE_COLUMNS = 'id, ship_id, kind, frequency, title, preset_key, position, created_at, updated_at'
const TEMPLATE_ITEM_COLUMNS = 'id, ship_id, template_id, position, section, text, linked_type_key, created_at, updated_at'
const RECORD_COLUMNS =
  'id, ship_id, template_id, template_title, kind, frequency, performed_date, performed_time, zone_offset_minutes, performed_by, notes, created_at, updated_at'
const RECORD_ITEM_COLUMNS = 'id, ship_id, record_id, template_item_id, position, section, text, result, note, created_at, updated_at'

// ---------------------------------------------------------------------------------------------
// mappers

export function rowToChecklistTemplate(row: ChecklistTemplateRow): ChecklistTemplate {
  return {
    id: row.id,
    shipId: row.ship_id,
    kind: oneOf<LsaCategory>(LSA_CATEGORIES, row.kind, 'lsa'),
    frequency: oneOf<ChecklistFrequency>(CHECKLIST_FREQUENCIES, row.frequency, 'weekly'),
    title: asText(row.title),
    presetKey: asTextOrNull(row.preset_key),
    position: asIntOrNull(row.position) ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function checklistTemplateToRow(t: ChecklistTemplate): ChecklistTemplateRow {
  return {
    id: t.id,
    ship_id: t.shipId,
    kind: t.kind,
    frequency: t.frequency,
    title: t.title,
    preset_key: t.presetKey,
    position: t.position,
    created_at: t.createdAt,
    updated_at: t.updatedAt,
  }
}

export function rowToChecklistTemplateItem(row: ChecklistTemplateItemRow): ChecklistTemplateItem {
  return {
    id: row.id,
    shipId: row.ship_id,
    templateId: row.template_id,
    position: asIntOrNull(row.position) ?? 0,
    section: blankToNull(row.section),
    text: asText(row.text),
    linkedTypeKey: asTextOrNull(row.linked_type_key),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function templateItemToRow(i: ChecklistTemplateItem): ChecklistTemplateItemRow {
  return {
    id: i.id,
    ship_id: i.shipId,
    template_id: i.templateId,
    position: i.position,
    section: i.section,
    text: i.text,
    linked_type_key: i.linkedTypeKey,
    created_at: i.createdAt,
    updated_at: i.updatedAt,
  }
}

export function rowToChecklistRecord(row: ChecklistRecordRow): ChecklistRecord {
  return {
    id: row.id,
    shipId: row.ship_id,
    templateId: asTextOrNull(row.template_id),
    templateTitle: asText(row.template_title),
    kind: oneOf<LsaCategory>(LSA_CATEGORIES, row.kind, 'lsa'),
    frequency: oneOf<ChecklistFrequency>(CHECKLIST_FREQUENCIES, row.frequency, 'weekly'),
    performedDate: asText(row.performed_date),
    performedTime: asTextOrNull(row.performed_time),
    zoneOffsetMinutes: asIntOrNull(row.zone_offset_minutes) ?? 0,
    performedBy: asText(row.performed_by),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function rowToChecklistRecordItem(row: ChecklistRecordItemRow): ChecklistRecordItem {
  return {
    id: row.id,
    shipId: row.ship_id,
    recordId: row.record_id,
    templateItemId: asTextOrNull(row.template_item_id),
    position: asIntOrNull(row.position) ?? 0,
    section: blankToNull(row.section),
    text: asText(row.text),
    result: oneOf<ChecklistResult>(CHECKLIST_RESULTS, row.result, 'na'),
    note: asTextOrNull(row.note),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/** Section headings: trimmed; blank means none. */
function blankToNull(value: unknown): string | null {
  const text = asTextOrNull(value)?.trim()
  return text ? text : null
}

function checkLinkedType(key: string | null | undefined): void {
  if (key !== undefined && key !== null && !isLsaPresetKey(key)) throw new ValidationError('Invalid checklist line', [`linkedTypeKey: unknown equipment type "${key}"`])
}

// ---------------------------------------------------------------------------------------------
// templates

/** A ship's templates in display order. */
export async function listChecklistTemplates(db: Executor, shipId: string): Promise<ChecklistTemplate[]> {
  const rows = await db.query<ChecklistTemplateRow>(`SELECT ${TEMPLATE_COLUMNS} FROM checklist_template WHERE ship_id = ? ORDER BY position ASC, created_at ASC, rowid ASC`, [shipId])
  return rows.map(rowToChecklistTemplate)
}

export async function countChecklistTemplates(db: Executor, shipId: string): Promise<number> {
  const rows = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM checklist_template WHERE ship_id = ?', [shipId])
  return Number(rows[0]?.n ?? 0)
}

export async function getChecklistTemplate(db: Executor, id: string): Promise<ChecklistTemplate | null> {
  const rows = await db.query<ChecklistTemplateRow>(`SELECT ${TEMPLATE_COLUMNS} FROM checklist_template WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToChecklistTemplate(row) : null
}

export async function requireChecklistTemplate(db: Executor, id: string): Promise<ChecklistTemplate> {
  const t = await getChecklistTemplate(db, id)
  if (!t) throw new NotFoundError('checklist_template', id)
  return t
}

/** A template's lines in order. */
export async function listChecklistTemplateItems(db: Executor, templateId: string): Promise<ChecklistTemplateItem[]> {
  const rows = await db.query<ChecklistTemplateItemRow>(
    `SELECT ${TEMPLATE_ITEM_COLUMNS} FROM checklist_template_item WHERE template_id = ? ORDER BY position ASC, created_at ASC, rowid ASC`,
    [templateId],
  )
  return rows.map(rowToChecklistTemplateItem)
}

export interface ChecklistTemplateWithItems {
  template: ChecklistTemplate
  items: ChecklistTemplateItem[]
}

export async function getChecklistTemplateWithItems(db: Executor, id: string): Promise<ChecklistTemplateWithItems | null> {
  const template = await getChecklistTemplate(db, id)
  return template ? { template, items: await listChecklistTemplateItems(db, id) } : null
}

async function nextTemplatePosition(tx: Executor, shipId: string): Promise<number> {
  const rows = await tx.query<{ m: number | null }>('SELECT MAX(position) AS m FROM checklist_template WHERE ship_id = ?', [shipId])
  return (rows[0]?.m ?? -1) + 1
}

/** Creates a template (at the end of the list) with its lines. Throws `NotFoundError` for an unknown ship. */
export async function createChecklistTemplate(db: Executor, input: ChecklistTemplateInput): Promise<ChecklistTemplateWithItems> {
  const data = validateWith(checklistTemplateInputSchema, input, 'checklist')
  for (const line of data.items ?? []) checkLinkedType(line.linkedTypeKey)
  return withTransaction(db, async (tx) => {
    const ship = await tx.query('SELECT 1 AS x FROM ship WHERE id = ?', [data.shipId])
    if (ship.length === 0) throw new NotFoundError('ship', data.shipId)
    const now = nowIso()
    const template: ChecklistTemplate = {
      id: newId(),
      shipId: data.shipId,
      kind: data.kind,
      frequency: data.frequency,
      title: data.title,
      presetKey: data.presetKey ?? null,
      position: await nextTemplatePosition(tx, data.shipId),
      createdAt: now,
      updatedAt: now,
    }
    await insertRow(tx, 'checklist_template', checklistTemplateToRow(template))
    const items = (data.items ?? []).map((line, position) => ({
      id: newId(),
      shipId: template.shipId,
      templateId: template.id,
      position,
      section: blankToNull(line.section),
      text: line.text,
      linkedTypeKey: line.linkedTypeKey ?? null,
      createdAt: now,
      updatedAt: now,
    }))
    for (const item of items) await insertRow(tx, 'checklist_template_item', templateItemToRow(item))
    return { template, items }
  })
}

export async function updateChecklistTemplate(db: Executor, id: string, patch: ChecklistTemplatePatch): Promise<ChecklistTemplate> {
  const data = validateWith(checklistTemplatePatchSchema, patch, 'checklist')
  return withTransaction(db, async (tx) => {
    await requireChecklistTemplate(tx, id)
    const update = buildUpdate({
      table: 'checklist_template',
      set: { kind: data.kind, frequency: data.frequency, title: data.title, position: data.position, updated_at: nowIso() },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireChecklistTemplate(tx, id)
  })
}

/**
 * Deletes a template, its lines and its unsaved draft. Its records stay (they keep their snapshot;
 * `templateId` becomes null).
 */
export async function deleteChecklistTemplate(db: Executor, id: string): Promise<boolean> {
  return withTransaction(db, async (tx) => {
    const result = await tx.run('DELETE FROM checklist_template WHERE id = ?', [id])
    await clearDraft(tx, checklistDraftKey(id))
    return result.changes > 0
  })
}

// ---------------------------------------------------------------------------------------------
// drafts (a started, unsaved checklist; craft rule E4)

/** Draft key of a template's unsaved run (`app_setting` row `draft.checklist.<templateId>`, kept in backups). */
export function checklistDraftKey(templateId: string): string {
  return `checklist.${templateId}`
}

/** Keeps the in-progress run so it can be resumed. Throws `NotFoundError` for an unknown template. */
export async function saveChecklistDraft(db: Executor, draft: ChecklistDraft): Promise<void> {
  const data = validateWith(checklistDraftSchema, draft, 'checklist draft')
  await requireChecklistTemplate(db, data.templateId)
  await saveDraft(db, checklistDraftKey(data.templateId), data)
}

/** The unsaved run of a template, or null (none, unreadable, or its template is gone). */
export async function loadChecklistDraft(db: Executor, templateId: string): Promise<ChecklistDraft | null> {
  const draft = await loadDraft(db, checklistDraftKey(templateId), checklistDraftSchema)
  if (!draft || draft.templateId !== templateId) return null
  return draft
}

export async function clearChecklistDraft(db: Executor, templateId: string): Promise<void> {
  await clearDraft(db, checklistDraftKey(templateId))
}

/** Templates of a ship that have an unsaved run (to show "Continue the weekly check"). */
export async function listChecklistDrafts(db: Executor, shipId: string): Promise<ChecklistDraft[]> {
  const out: ChecklistDraft[] = []
  for (const template of await listChecklistTemplates(db, shipId)) {
    const draft = await loadChecklistDraft(db, template.id)
    if (draft) out.push(draft)
  }
  return out
}

/** Sets the order of a ship's templates. `orderedIds` must be exactly the ship's template ids. */
export async function reorderChecklistTemplates(db: Executor, shipId: string, orderedIds: readonly string[]): Promise<ChecklistTemplate[]> {
  return withTransaction(db, async (tx) => {
    assertPermutation((await listChecklistTemplates(tx, shipId)).map((t) => t.id), orderedIds, 'checklists')
    const now = nowIso()
    for (const [position, id] of orderedIds.entries()) await tx.run('UPDATE checklist_template SET position = ?, updated_at = ? WHERE id = ?', [position, now, id])
    return listChecklistTemplates(tx, shipId)
  })
}

async function renumber(tx: Executor, ids: readonly string[]): Promise<void> {
  const now = nowIso()
  for (const [position, id] of ids.entries()) await tx.run('UPDATE checklist_template_item SET position = ?, updated_at = ? WHERE id = ?', [position, now, id])
}

/** Adds a line (at `position`, default the end); the following lines move down. */
export async function addChecklistTemplateItem(db: Executor, input: ChecklistTemplateItemInput): Promise<ChecklistTemplateItem> {
  const data = validateWith(checklistTemplateItemInputSchema, input, 'checklist line')
  checkLinkedType(data.linkedTypeKey)
  return withTransaction(db, async (tx) => {
    const template = await requireChecklistTemplate(tx, data.templateId)
    const existing = await listChecklistTemplateItems(tx, template.id)
    const at = Math.min(data.position ?? existing.length, existing.length)
    const now = nowIso()
    const item: ChecklistTemplateItem = {
      id: newId(),
      shipId: template.shipId,
      templateId: template.id,
      position: at,
      section: blankToNull(data.section),
      text: data.text,
      linkedTypeKey: data.linkedTypeKey ?? null,
      createdAt: now,
      updatedAt: now,
    }
    await insertRow(tx, 'checklist_template_item', templateItemToRow(item))
    const ids = existing.map((e) => e.id)
    ids.splice(at, 0, item.id)
    await renumber(tx, ids)
    return item
  })
}

export async function updateChecklistTemplateItem(db: Executor, id: string, patch: ChecklistTemplateItemPatch): Promise<ChecklistTemplateItem> {
  const data = validateWith(checklistTemplateItemPatchSchema, patch, 'checklist line')
  checkLinkedType(data.linkedTypeKey)
  return withTransaction(db, async (tx) => {
    const section = data.section === undefined ? undefined : blankToNull(data.section)
    const update = buildUpdate({
      table: 'checklist_template_item',
      set: { section, text: data.text, linked_type_key: data.linkedTypeKey, updated_at: nowIso() },
      whereValue: id,
    })
    if (update) {
      const result = await tx.run(update.sql, update.params)
      if (result.changes === 0) throw new NotFoundError('checklist_template_item', id)
    }
    const rows = await tx.query<ChecklistTemplateItemRow>(`SELECT ${TEMPLATE_ITEM_COLUMNS} FROM checklist_template_item WHERE id = ?`, [id])
    if (!rows[0]) throw new NotFoundError('checklist_template_item', id)
    return rowToChecklistTemplateItem(rows[0])
  })
}

/** Deletes a line and closes the gap. Records that answered it keep their snapshot. */
export async function deleteChecklistTemplateItem(db: Executor, id: string): Promise<boolean> {
  return withTransaction(db, async (tx) => {
    const rows = await tx.query<{ template_id: string }>('SELECT template_id FROM checklist_template_item WHERE id = ?', [id])
    const templateId = rows[0]?.template_id
    if (!templateId) return false
    await tx.run('DELETE FROM checklist_template_item WHERE id = ?', [id])
    await renumber(tx, (await listChecklistTemplateItems(tx, templateId)).map((i) => i.id))
    return true
  })
}

/** Sets the order of a template's lines. `orderedIds` must be exactly its line ids. */
export async function reorderChecklistTemplateItems(db: Executor, templateId: string, orderedIds: readonly string[]): Promise<ChecklistTemplateItem[]> {
  return withTransaction(db, async (tx) => {
    await requireChecklistTemplate(tx, templateId)
    assertPermutation((await listChecklistTemplateItems(tx, templateId)).map((i) => i.id), orderedIds, 'checklist lines')
    await renumber(tx, orderedIds)
    return listChecklistTemplateItems(tx, templateId)
  })
}

/** Moves one line to `toIndex` (clamped). */
export async function moveChecklistTemplateItem(db: Executor, id: string, toIndex: number): Promise<ChecklistTemplateItem[]> {
  return withTransaction(db, async (tx) => {
    const rows = await tx.query<{ template_id: string }>('SELECT template_id FROM checklist_template_item WHERE id = ?', [id])
    const templateId = rows[0]?.template_id
    if (!templateId) throw new NotFoundError('checklist_template_item', id)
    const ids = (await listChecklistTemplateItems(tx, templateId)).map((i) => i.id).filter((x) => x !== id)
    const at = Math.max(0, Math.min(Number.isFinite(toIndex) ? Math.trunc(toIndex) : ids.length, ids.length))
    ids.splice(at, 0, id)
    await renumber(tx, ids)
    return listChecklistTemplateItems(tx, templateId)
  })
}

// ---------------------------------------------------------------------------------------------
// defaults

export interface DefaultTemplateOptions {
  /** Translate function for titles and lines in the user's language (English when absent or missing). */
  t?: TextLookup
}

export interface LoadDefaultsOptions extends DefaultTemplateOptions {
  /** Which defaults (default: all four). */
  keys?: readonly DefaultChecklistKey[]
  /** Reset the lines (and title) of defaults the ship already has to the default text. Default false. */
  resetExisting?: boolean
}

export interface LoadDefaultsResult {
  created: ChecklistTemplateWithItems[]
  reset: ChecklistTemplateWithItems[]
  /** Defaults the ship already had and that were left alone. */
  skipped: DefaultChecklistKey[]
}

function defaultLines(key: DefaultChecklistKey, t?: TextLookup): { title: string; items: Array<{ section: string | null; text: string; linkedTypeKey: string | null }> } {
  const def = DEFAULT_CHECKLIST_TEMPLATES.find((d) => d.key === key)
  if (!def) throw new ValidationError('Unknown default checklist', [key])
  return {
    title: localizedDefault(def.titleKey, def.title, t),
    items: def.items.map((i) => ({
      section: i.sectionKey && i.section ? localizedDefault(i.sectionKey, i.section, t) : null,
      text: localizedDefault(i.textKey, i.text, t),
      linkedTypeKey: i.linkedTypeKey,
    })),
  }
}

/**
 * "Load defaults": adds the default templates the ship does not have yet (matched by preset key),
 * and with `resetExisting` puts the default title and lines back on the ones it has (records are
 * not touched). One transaction.
 */
export async function loadDefaultChecklistTemplates(db: Executor, shipId: string, options: LoadDefaultsOptions = {}): Promise<LoadDefaultsResult> {
  const keys = options.keys ?? DEFAULT_CHECKLIST_TEMPLATES.map((d) => d.key)
  return withTransaction(db, async (tx) => {
    const existing = await listChecklistTemplates(tx, shipId)
    const result: LoadDefaultsResult = { created: [], reset: [], skipped: [] }
    for (const key of keys) {
      const def = DEFAULT_CHECKLIST_TEMPLATES.find((d) => d.key === key)
      if (!def) throw new ValidationError('Unknown default checklist', [String(key)])
      const lines = defaultLines(key, options.t)
      const have = existing.find((t) => t.presetKey === key)
      if (!have) {
        result.created.push(await createChecklistTemplate(tx, { shipId, kind: def.kind, frequency: def.frequency, title: lines.title, presetKey: key, items: lines.items }))
      } else if (options.resetExisting) {
        const now = nowIso()
        await tx.run('UPDATE checklist_template SET title = ?, kind = ?, frequency = ?, updated_at = ? WHERE id = ?', [lines.title, def.kind, def.frequency, now, have.id])
        await tx.run('DELETE FROM checklist_template_item WHERE template_id = ?', [have.id])
        for (const [position, line] of lines.items.entries()) {
          await insertRow(
            tx,
            'checklist_template_item',
            templateItemToRow({
              id: newId(),
              shipId,
              templateId: have.id,
              position,
              section: line.section,
              text: line.text,
              linkedTypeKey: line.linkedTypeKey,
              createdAt: now,
              updatedAt: now,
            }),
          )
        }
        result.reset.push({ template: await requireChecklistTemplate(tx, have.id), items: await listChecklistTemplateItems(tx, have.id) })
      } else result.skipped.push(key)
    }
    return result
  })
}

/**
 * First use: creates the four defaults when the ship has no checklist template at all, and returns
 * the ship's templates either way. (A ship whose user deleted every template gets them again; use
 * `loadDefaultChecklistTemplates` for an explicit "Load defaults".)
 */
export async function ensureDefaultChecklistTemplates(db: Executor, shipId: string, options: DefaultTemplateOptions = {}): Promise<ChecklistTemplate[]> {
  return withTransaction(db, async (tx) => {
    if ((await countChecklistTemplates(tx, shipId)) === 0) await loadDefaultChecklistTemplates(tx, shipId, { t: options.t })
    return listChecklistTemplates(tx, shipId)
  })
}

// ---------------------------------------------------------------------------------------------
// records

export interface ChecklistRecordWithItems {
  record: ChecklistRecord
  items: ChecklistRecordItem[]
  /** Defects raised from this record (open or closed since). */
  defects: Defect[]
}

/**
 * Saves a completed checklist in one transaction: the record (template title, kind and frequency
 * snapshotted), each line's result with a snapshot of its text, and an open defect for every
 * "Defect" result (opened on `performedDate`, text = `defectDescription`, else the note, else the
 * line; linked to `lsaItemId` when given, which must be on the same ship). A `templateItemId` must
 * belong to the template and may be answered once. Throws `ValidationError` / `NotFoundError`.
 */
export async function completeChecklistRecord(db: Executor, input: ChecklistRecordInput): Promise<ChecklistRecordWithItems> {
  const data = validateWith(checklistRecordInputSchema, input, 'checklist record')
  return withTransaction(db, async (tx) => {
    const template = await requireChecklistTemplate(tx, data.templateId)
    const lines = new Map((await listChecklistTemplateItems(tx, template.id)).map((l) => [l.id, l]))
    const seen = new Set<string>()
    const issues: string[] = []
    data.items.forEach((item, index) => {
      if (item.templateItemId) {
        if (!lines.has(item.templateItemId)) issues.push(`items.${index}.templateItemId: not a line of this checklist`)
        else if (seen.has(item.templateItemId)) issues.push(`items.${index}.templateItemId: answered twice`)
        seen.add(item.templateItemId)
      } else if (!item.text) issues.push(`items.${index}.text: required for a line not from the checklist`)
      if (item.result !== 'defect' && (item.lsaItemId || item.defectDescription)) issues.push(`items.${index}: equipment and defect text only go with a "Defect" result`)
    })
    if (issues.length) throw new ValidationError('Invalid checklist record', issues)
    for (const item of data.items) await checkLsaItemOnShip(tx, item.lsaItemId, template.shipId, 'checklist record')

    const now = nowIso()
    const record: ChecklistRecord = {
      id: newId(),
      shipId: template.shipId,
      templateId: template.id,
      templateTitle: template.title,
      kind: template.kind,
      frequency: template.frequency,
      performedDate: data.performedDate,
      performedTime: data.performedTime ?? null,
      zoneOffsetMinutes: data.zoneOffsetMinutes ?? 0,
      performedBy: data.performedBy,
      notes: data.notes ?? null,
      createdAt: now,
      updatedAt: now,
    }
    await insertRow(tx, 'checklist_record', {
      id: record.id,
      ship_id: record.shipId,
      template_id: record.templateId,
      template_title: record.templateTitle,
      kind: record.kind,
      frequency: record.frequency,
      performed_date: record.performedDate,
      performed_time: record.performedTime,
      zone_offset_minutes: record.zoneOffsetMinutes,
      performed_by: record.performedBy,
      notes: record.notes,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    } satisfies ChecklistRecordRow)

    const items: ChecklistRecordItem[] = []
    const defects: Defect[] = []
    for (const [position, input] of data.items.entries()) {
      const line = input.templateItemId ? lines.get(input.templateItemId) : undefined
      const item: ChecklistRecordItem = {
        id: newId(),
        shipId: record.shipId,
        recordId: record.id,
        templateItemId: line?.id ?? null,
        position,
        section: line?.section ?? null,
        text: input.text ?? line?.text ?? '',
        result: input.result,
        note: input.note?.trim() ? input.note : null,
        createdAt: now,
        updatedAt: now,
      }
      await insertRow(tx, 'checklist_record_item', {
        id: item.id,
        ship_id: item.shipId,
        record_id: item.recordId,
        template_item_id: item.templateItemId,
        position: item.position,
        section: item.section,
        text: item.text,
        result: item.result,
        note: item.note,
        created_at: item.createdAt,
        updated_at: item.updatedAt,
      } satisfies ChecklistRecordItemRow)
      items.push(item)
      if (item.result === 'defect') {
        const defect = buildDefect(
          {
            shipId: record.shipId,
            lsaItemId: input.lsaItemId ?? null,
            checklistRecordItemId: item.id,
            openedDate: record.performedDate,
            description: (input.defectDescription ?? item.note ?? item.text).trim().slice(0, 2000) || item.text,
          },
          now,
        )
        await insertDefect(tx, defect)
        defects.push(defect)
      }
    }
    // The run is saved: its draft has done its job.
    await clearDraft(tx, checklistDraftKey(template.id))
    return { record, items, defects }
  })
}

export interface ChecklistException {
  /** The template line that is not OK. */
  templateItemId: string
  result: 'defect' | 'na'
  note?: string | null
  /** Defects only: the equipment concerned (same ship). */
  lsaItemId?: string | null
  defectDescription?: string
}

export interface RunChecklistInput {
  /** Who did it (the person's name). */
  performedBy: string
  /** Default: today's ship date. */
  performedDate?: string
  /** Default: the ship's time now (`HH:mm`). */
  performedTime?: string | null
  notes?: string | null
  /** Lines that are not OK; every other line is recorded OK. */
  exceptions?: readonly ChecklistException[]
}

function hhmmAt(now: Date, offsetMinutes: number): string {
  const ship = new Date(now.getTime() + offsetMinutes * 60_000)
  return `${String(ship.getUTCHours()).padStart(2, '0')}:${String(ship.getUTCMinutes()).padStart(2, '0')}`
}

/**
 * "Run the weekly check" in one call: every line of the template is recorded OK except the given
 * exceptions (defects open defect entries), dated today in ship time unless a date is given, and
 * the draft is cleared. Same transaction and rules as `completeChecklistRecord`.
 */
export async function runChecklist(db: Executor, templateId: string, input: RunChecklistInput, options: { now?: () => Date } = {}): Promise<ChecklistRecordWithItems> {
  return withTransaction(db, async (tx) => {
    const lines = await listChecklistTemplateItems(tx, (await requireChecklistTemplate(tx, templateId)).id)
    const byLine = new Map(lines.map((l) => [l.id, l]))
    const unknown = (input.exceptions ?? []).filter((e) => !byLine.has(e.templateItemId)).map((e) => `exceptions: "${e.templateItemId}" is not a line of this checklist`)
    if (unknown.length) throw new ValidationError('Invalid checklist run', unknown)
    const answers = allOkAnswers(lines).map((answer) => {
      const exception = input.exceptions?.find((e) => e.templateItemId === answer.templateItemId)
      return exception ? { ...answer, ...exception, templateItemId: answer.templateItemId } : answer
    })
    const now = (options.now ?? (() => new Date()))()
    const offset = (await getSetting(tx, 'time')).zoneOffsetMinutes
    return completeChecklistRecord(tx, {
      templateId,
      performedDate: input.performedDate ?? (await shipToday(tx, () => now)),
      performedTime: input.performedTime === undefined ? hhmmAt(now, offset) : input.performedTime,
      zoneOffsetMinutes: offset,
      performedBy: input.performedBy,
      notes: input.notes ?? null,
      items: answersToRecordItems(answers),
    })
  })
}

export interface ListRecordsOptions {
  templateId?: string
  /** Inclusive ship dates. */
  from?: string
  to?: string
  limit?: number
}

/** A ship's records, newest first. */
export async function listChecklistRecords(db: Executor, shipId: string, options: ListRecordsOptions = {}): Promise<ChecklistRecord[]> {
  const where = ['ship_id = ?']
  const params: Array<string | number> = [shipId]
  if (options.templateId) {
    where.push('template_id = ?')
    params.push(options.templateId)
  }
  if (options.from) {
    where.push('performed_date >= ?')
    params.push(options.from)
  }
  if (options.to) {
    where.push('performed_date <= ?')
    params.push(options.to)
  }
  params.push(clampLimit(options.limit, 500))
  const rows = await db.query<ChecklistRecordRow>(
    `SELECT ${RECORD_COLUMNS} FROM checklist_record WHERE ${where.join(' AND ')} ORDER BY performed_date DESC, performed_time DESC, created_at DESC, rowid DESC LIMIT ?`,
    params,
  )
  return rows.map(rowToChecklistRecord)
}

export async function listChecklistRecordItems(db: Executor, recordId: string): Promise<ChecklistRecordItem[]> {
  const rows = await db.query<ChecklistRecordItemRow>(`SELECT ${RECORD_ITEM_COLUMNS} FROM checklist_record_item WHERE record_id = ? ORDER BY position ASC, rowid ASC`, [recordId])
  return rows.map(rowToChecklistRecordItem)
}

export async function getChecklistRecord(db: Executor, id: string): Promise<ChecklistRecordWithItems | null> {
  const rows = await db.query<ChecklistRecordRow>(`SELECT ${RECORD_COLUMNS} FROM checklist_record WHERE id = ?`, [id])
  const row = rows[0]
  if (!row) return null
  return { record: rowToChecklistRecord(row), items: await listChecklistRecordItems(db, id), defects: await listDefectsForRecord(db, id) }
}

export async function requireChecklistRecord(db: Executor, id: string): Promise<ChecklistRecordWithItems> {
  const found = await getChecklistRecord(db, id)
  if (!found) throw new NotFoundError('checklist_record', id)
  return found
}

/** The latest record of a template (by ship date, then time), or null. */
export async function getLastChecklistRecord(db: Executor, templateId: string): Promise<ChecklistRecord | null> {
  const rows = await db.query<ChecklistRecordRow>(
    `SELECT ${RECORD_COLUMNS} FROM checklist_record WHERE template_id = ? ORDER BY performed_date DESC, performed_time DESC, created_at DESC, rowid DESC LIMIT 1`,
    [templateId],
  )
  const row = rows[0]
  return row ? rowToChecklistRecord(row) : null
}

/** Each of a ship's templates with its latest record (for due dates on Home). */
export async function listChecklistTemplatesWithLastRecord(db: Executor, shipId: string): Promise<Array<{ template: ChecklistTemplate; lastRecord: ChecklistRecord | null }>> {
  const templates = await listChecklistTemplates(db, shipId)
  const out: Array<{ template: ChecklistTemplate; lastRecord: ChecklistRecord | null }> = []
  for (const template of templates) out.push({ template, lastRecord: await getLastChecklistRecord(db, template.id) })
  return out
}

const recordPatchSchema = z
  .object({ performedBy: z.string().trim().min(1).max(200), notes: z.string().max(4000).nullable(), performedDate: ymdSchema, performedTime: hhmmSchema.nullable() })
  .partial()
export type ChecklistRecordPatch = z.infer<typeof recordPatchSchema>

/** Corrects a record's header (who, notes, date, time). Lines and defects are not changed here. */
export async function updateChecklistRecord(db: Executor, id: string, patch: ChecklistRecordPatch): Promise<ChecklistRecord> {
  const data = validateWith(recordPatchSchema, patch, 'checklist record')
  return withTransaction(db, async (tx) => {
    const update = buildUpdate({
      table: 'checklist_record',
      set: { performed_by: data.performedBy, notes: data.notes, performed_date: data.performedDate, performed_time: data.performedTime, updated_at: nowIso() },
      whereValue: id,
    })
    if (update) {
      const result = await tx.run(update.sql, update.params)
      if (result.changes === 0) throw new NotFoundError('checklist_record', id)
    }
    return (await requireChecklistRecord(tx, id)).record
  })
}

/**
 * Deletes a record and its lines with their photo metadata (returned for file deletion). Defects
 * raised by it stay, unlinked. Prefer `deleteChecklistRecordAndFiles` from `@/data/attachments`.
 */
export async function deleteChecklistRecord(db: Executor, id: string): Promise<{ deleted: boolean; attachmentIds: string[] }> {
  return withTransaction(db, async (tx) => {
    const where = "owner_table = 'checklist_record_item' AND owner_id IN (SELECT id FROM checklist_record_item WHERE record_id = ?)"
    const photos = await tx.query<{ id: string }>(`SELECT id FROM attachment WHERE ${where}`, [id])
    await tx.run(`DELETE FROM attachment WHERE ${where}`, [id])
    const result = await tx.run('DELETE FROM checklist_record WHERE id = ?', [id])
    return { deleted: result.changes > 0, attachmentIds: photos.map((p) => p.id) }
  })
}

export const checklistTemplatesRepo = {
  list: listChecklistTemplates,
  count: countChecklistTemplates,
  get: getChecklistTemplate,
  require: requireChecklistTemplate,
  getWithItems: getChecklistTemplateWithItems,
  listItems: listChecklistTemplateItems,
  create: createChecklistTemplate,
  update: updateChecklistTemplate,
  delete: deleteChecklistTemplate,
  reorder: reorderChecklistTemplates,
  addItem: addChecklistTemplateItem,
  updateItem: updateChecklistTemplateItem,
  deleteItem: deleteChecklistTemplateItem,
  reorderItems: reorderChecklistTemplateItems,
  moveItem: moveChecklistTemplateItem,
  loadDefaults: loadDefaultChecklistTemplates,
  ensureDefaults: ensureDefaultChecklistTemplates,
  listWithLastRecord: listChecklistTemplatesWithLastRecord,
  saveDraft: saveChecklistDraft,
  loadDraft: loadChecklistDraft,
  clearDraft: clearChecklistDraft,
  listDrafts: listChecklistDrafts,
}

export const checklistRecordsRepo = {
  complete: completeChecklistRecord,
  run: runChecklist,
  list: listChecklistRecords,
  listItems: listChecklistRecordItems,
  get: getChecklistRecord,
  require: requireChecklistRecord,
  last: getLastChecklistRecord,
  update: updateChecklistRecord,
  delete: deleteChecklistRecord,
}
