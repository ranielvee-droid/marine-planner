/**
 * `ship_certificate` repository (Phase 3 brief §6.3, lead interpretation 4): the ship's statutory
 * and class certificates with their annual / intermediate survey windows.
 *
 * - Status and survey windows are computed (`domain/shipDue.ts`), never stored. What is stored:
 *   the survey arrangement (`surveyMode`, `intermediateYear`) and per-window overrides
 *   (`windowOverrides`: anniversary, opening, closing, and the date the survey was done).
 * - A preset's survey arrangement and "No expiry" are the defaults when the input leaves them out.
 * - Scans are `attachment` rows (owner_table 'ship_certificate', kinds 'front' | 'back' | 'pdf').
 *   `deleteShipCertificate` removes their metadata and returns the ids; use
 *   `deleteShipCertificateAndFiles` (`@/data/attachments`).
 */
import { NotFoundError, ValidationError } from '@/domain/errors'
import { newId, nowIso } from '@/domain/ids'
import { tryParseJson } from '@/domain/json'
import {
  type ShipCertificateInput,
  type ShipCertificatePatch,
  shipCertificateInputSchema,
  shipCertificatePatchSchema,
  surveyWindowIndexSchema,
  surveyWindowOverrideSchema,
  ymdSchema,
} from '@/domain/schemas'
import { getShipCertificatePreset, isShipCertificatePresetKey } from '@/domain/shipPresets'
import {
  type Attachment,
  type AttachmentRow,
  SURVEY_MODES,
  type ShipCertificate,
  type ShipCertificateRow,
  type SurveyMode,
  type SurveyWindowOverride,
  type SurveyWindowOverrides,
} from '@/domain/types'
import { rowToAttachment } from './attachments'
import { type Executor, asIntOrNull, asText, asTextOrNull, boolToInt, buildUpdate, insertRow, intToBool, oneOf, validateWith, withTransaction } from './_shared'

export type { ShipCertificateInput, ShipCertificatePatch } from '@/domain/schemas'

const COLUMNS =
  'id, ship_id, type_key, custom_name, number, issuing_authority, issue_date, expiry_date, no_expiry, survey_mode, intermediate_year, window_overrides_json, notes, created_at, updated_at'
const SELECT = `SELECT ${COLUMNS} FROM ship_certificate`
/** Soonest expiry first; "No expiry" and undated last; then creation order. */
const ORDER = 'ORDER BY (expiry_date IS NULL) ASC, expiry_date ASC, created_at ASC, rowid ASC'

/** Stored overrides, keeping only well-formed entries (a hand-edited or damaged value never breaks a screen). */
export function parseWindowOverrides(json: unknown): SurveyWindowOverrides {
  if (typeof json !== 'string' || json === '') return {}
  const parsed = tryParseJson(json)
  if (!parsed.ok || typeof parsed.value !== 'object' || parsed.value === null || Array.isArray(parsed.value)) return {}
  const out: SurveyWindowOverrides = {}
  for (const [key, value] of Object.entries(parsed.value as Record<string, unknown>)) {
    if (!/^([1-9]|10)$/.test(key)) continue
    const result = surveyWindowOverrideSchema.safeParse(value)
    if (result.success && Object.keys(result.data).length > 0) out[key] = result.data
  }
  return out
}

function intermediateOf(value: unknown): 2 | 3 | null {
  const n = asIntOrNull(value)
  return n === 2 || n === 3 ? n : null
}

export function rowToShipCertificate(row: ShipCertificateRow): ShipCertificate {
  const noExpiry = intToBool(row.no_expiry)
  return {
    id: row.id,
    shipId: row.ship_id,
    typeKey: asTextOrNull(row.type_key),
    customName: asTextOrNull(row.custom_name),
    number: asText(row.number),
    issuingAuthority: asTextOrNull(row.issuing_authority),
    issueDate: asTextOrNull(row.issue_date),
    expiryDate: noExpiry ? null : asTextOrNull(row.expiry_date),
    noExpiry,
    surveyMode: oneOf<SurveyMode>(SURVEY_MODES, row.survey_mode, 'none'),
    intermediateYear: intermediateOf(row.intermediate_year),
    windowOverrides: parseWindowOverrides(row.window_overrides_json),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function shipCertificateToRow(c: ShipCertificate): ShipCertificateRow {
  return {
    id: c.id,
    ship_id: c.shipId,
    type_key: c.typeKey,
    custom_name: c.customName,
    number: c.number,
    issuing_authority: c.issuingAuthority,
    issue_date: c.issueDate,
    expiry_date: c.expiryDate,
    no_expiry: boolToInt(c.noExpiry),
    survey_mode: c.surveyMode,
    intermediate_year: c.intermediateYear,
    window_overrides_json: JSON.stringify(c.windowOverrides),
    notes: c.notes,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
  }
}

function checkSemantics(data: Pick<ShipCertificatePatch, 'typeKey' | 'noExpiry' | 'expiryDate'>): void {
  const issues: string[] = []
  if (data.typeKey !== undefined && data.typeKey !== null && !isShipCertificatePresetKey(data.typeKey)) {
    issues.push(`typeKey: unknown preset "${data.typeKey}" (use customName for other certificates)`)
  }
  if (data.noExpiry === true && typeof data.expiryDate === 'string') issues.push('expiryDate: must be empty when "No expiry" is set')
  if (issues.length) throw new ValidationError('Invalid ship certificate', issues)
}

/** `intermediateYear` only means something with 'annual_intermediate' (default 2 there). */
function normaliseIntermediate(mode: SurveyMode, year: 2 | 3 | null | undefined): 2 | 3 | null {
  return mode === 'annual_intermediate' ? (year ?? 2) : null
}

/** A ship's certificates: soonest expiry first, "No expiry" last. */
export async function listShipCertificates(db: Executor, shipId: string): Promise<ShipCertificate[]> {
  const rows = await db.query<ShipCertificateRow>(`${SELECT} WHERE ship_id = ? ${ORDER}`, [shipId])
  return rows.map(rowToShipCertificate)
}

export async function countShipCertificates(db: Executor, shipId: string): Promise<number> {
  const rows = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM ship_certificate WHERE ship_id = ?', [shipId])
  return Number(rows[0]?.n ?? 0)
}

export async function getShipCertificate(db: Executor, id: string): Promise<ShipCertificate | null> {
  const rows = await db.query<ShipCertificateRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToShipCertificate(row) : null
}

export async function requireShipCertificate(db: Executor, id: string): Promise<ShipCertificate> {
  const cert = await getShipCertificate(db, id)
  if (!cert) throw new NotFoundError('ship_certificate', id)
  return cert
}

/**
 * Creates a certificate. With a preset, `surveyMode`, `intermediateYear` and `noExpiry` default to
 * the preset's. Throws `ValidationError` (unknown preset, "No expiry" with a date) / `NotFoundError` (ship).
 */
export async function createShipCertificate(db: Executor, input: ShipCertificateInput): Promise<ShipCertificate> {
  const data = validateWith(shipCertificateInputSchema, input, 'ship certificate')
  checkSemantics(data)
  const preset = getShipCertificatePreset(data.typeKey)
  const now = nowIso()
  const noExpiry = data.noExpiry ?? (data.expiryDate ? false : (preset?.noExpiry ?? false))
  const surveyMode = data.surveyMode ?? preset?.surveyMode ?? 'none'
  const cert: ShipCertificate = {
    id: newId(),
    shipId: data.shipId,
    typeKey: data.typeKey ?? null,
    customName: data.customName ?? null,
    number: data.number ?? '',
    issuingAuthority: data.issuingAuthority ?? null,
    issueDate: data.issueDate ?? null,
    expiryDate: noExpiry ? null : (data.expiryDate ?? null),
    noExpiry,
    surveyMode,
    intermediateYear: normaliseIntermediate(surveyMode, data.intermediateYear ?? preset?.intermediateYear),
    windowOverrides: data.windowOverrides ?? {},
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
  await withTransaction(db, async (tx) => {
    const ship = await tx.query('SELECT 1 AS x FROM ship WHERE id = ?', [cert.shipId])
    if (ship.length === 0) throw new NotFoundError('ship', cert.shipId)
    await insertRow(tx, 'ship_certificate', shipCertificateToRow(cert))
  })
  return cert
}

/**
 * Partial patch (`undefined` = unchanged, `null` = cleared). `noExpiry: true` clears the expiry;
 * a new expiry clears `noExpiry`. Changing the survey mode keeps `intermediateYear` consistent.
 * `windowOverrides` replaces the whole map (use `setSurveyWindowOverride` for one window).
 */
export async function updateShipCertificate(db: Executor, id: string, patch: ShipCertificatePatch): Promise<ShipCertificate> {
  const data = validateWith(shipCertificatePatchSchema, patch, 'ship certificate')
  checkSemantics(data)
  return withTransaction(db, async (tx) => {
    const current = await requireShipCertificate(tx, id)
    let noExpiry = data.noExpiry
    let expiryDate = data.expiryDate
    if (noExpiry === true) expiryDate = null
    else if (typeof expiryDate === 'string' && current.noExpiry && noExpiry === undefined) noExpiry = false
    const mode = data.surveyMode ?? current.surveyMode
    const intermediate =
      data.surveyMode !== undefined || data.intermediateYear !== undefined
        ? normaliseIntermediate(mode, data.intermediateYear === undefined ? current.intermediateYear : data.intermediateYear)
        : undefined
    const update = buildUpdate({
      table: 'ship_certificate',
      set: {
        type_key: data.typeKey,
        custom_name: data.customName,
        number: data.number,
        issuing_authority: data.issuingAuthority,
        issue_date: data.issueDate,
        expiry_date: expiryDate,
        no_expiry: noExpiry === undefined ? undefined : boolToInt(noExpiry),
        survey_mode: data.surveyMode,
        intermediate_year: intermediate,
        window_overrides_json: data.windowOverrides === undefined ? undefined : JSON.stringify(data.windowOverrides),
        notes: data.notes,
        updated_at: nowIso(),
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireShipCertificate(tx, id)
  })
}

const windowIndexSchema = surveyWindowIndexSchema

/**
 * Sets (or with `null` removes) the override of one window (index 1 = first anniversary). Fields
 * left out of `override` are computed. Throws `ValidationError` for a bad index or dates.
 */
export async function setSurveyWindowOverride(db: Executor, id: string, index: number, override: SurveyWindowOverride | null): Promise<ShipCertificate> {
  const key = validateWith(windowIndexSchema, String(index), 'window index')
  const clean = override === null ? null : validateWith(surveyWindowOverrideSchema, override, 'survey window')
  return withTransaction(db, async (tx) => {
    const current = await requireShipCertificate(tx, id)
    const next: SurveyWindowOverrides = { ...current.windowOverrides }
    if (clean === null || Object.keys(clean).length === 0) delete next[key]
    else next[key] = clean
    await tx.run('UPDATE ship_certificate SET window_overrides_json = ?, updated_at = ? WHERE id = ?', [JSON.stringify(next), nowIso(), id])
    return requireShipCertificate(tx, id)
  })
}

/** Records (or with `null` clears) the date a window's survey was done; the window then reads "Done". */
export async function markSurveyWindowDone(db: Executor, id: string, index: number, doneDate: string | null): Promise<ShipCertificate> {
  const key = validateWith(windowIndexSchema, String(index), 'window index')
  const date = doneDate === null ? null : validateWith(ymdSchema, doneDate, 'survey date')
  return withTransaction(db, async (tx) => {
    const current = await requireShipCertificate(tx, id)
    const entry: SurveyWindowOverride = { ...(current.windowOverrides[key] ?? {}) }
    if (date === null) delete entry.doneDate
    else entry.doneDate = date
    return setSurveyWindowOverride(tx, id, index, Object.keys(entry).length > 0 ? entry : null)
  })
}

/** Scan metadata (front, back, pdf) in creation order. */
export async function listShipCertificateScans(db: Executor, id: string): Promise<Attachment[]> {
  const rows = await db.query<AttachmentRow>(
    "SELECT id, owner_table, owner_id, kind, file_name, mime, size_bytes, sha256, created_at FROM attachment WHERE owner_table = 'ship_certificate' AND owner_id = ? ORDER BY created_at ASC, rowid ASC",
    [id],
  )
  return rows.map(rowToAttachment)
}

/** Deletes a certificate and its scans' metadata. Prefer `deleteShipCertificateAndFiles` from `@/data/attachments`. */
export async function deleteShipCertificate(db: Executor, id: string): Promise<{ deleted: boolean; attachmentIds: string[] }> {
  return withTransaction(db, async (tx) => {
    const scans = await tx.query<{ id: string }>("SELECT id FROM attachment WHERE owner_table = 'ship_certificate' AND owner_id = ?", [id])
    await tx.run("DELETE FROM attachment WHERE owner_table = 'ship_certificate' AND owner_id = ?", [id])
    const result = await tx.run('DELETE FROM ship_certificate WHERE id = ?', [id])
    return { deleted: result.changes > 0, attachmentIds: scans.map((s) => s.id) }
  })
}

export const shipCertificatesRepo = {
  list: listShipCertificates,
  count: countShipCertificates,
  get: getShipCertificate,
  require: requireShipCertificate,
  create: createShipCertificate,
  update: updateShipCertificate,
  setWindowOverride: setSurveyWindowOverride,
  markWindowDone: markSurveyWindowDone,
  listScans: listShipCertificateScans,
  delete: deleteShipCertificate,
}
