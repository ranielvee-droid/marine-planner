/**
 * `certificate` repository: the document register (brief §6.1 b, lead interpretations 2 and 3).
 *
 * - Status (valid / expiring soon / expired) is computed from dates by `domain/expiry.ts`, never
 *   stored. `workflow` ('none' | 'in_renewal' | 'submitted_to_agency') is stored.
 * - Renewal: `renewCertificate` creates a new record pre-filled from the old one and links the old
 *   one to it (`supersededById`). Superseded records are hidden from `listCertificates` by default,
 *   raise no alerts, and are returned by `getRenewalHistory` of the new record. Deleting a record
 *   re-links its predecessor to its successor first, so only deleting the current head makes the
 *   previous version current again; deleting a middle or the oldest version keeps the chain intact.
 * - Scans live in `attachment` (owner_table 'certificate', kinds 'front' | 'back' | 'pdf');
 *   `deleteCertificate` removes their metadata in the same transaction and returns their ids.
 *   Use `deleteCertificateAndFiles` (`@/data/attachments`) so the files go too.
 */
import { AppError, NotFoundError, ValidationError } from '@/domain/errors'
import { getCertificatePreset, isCertificatePresetKey } from '@/domain/certificatePresets'
import { newId, nowIso } from '@/domain/ids'
import {
  type CertificateInput,
  type CertificatePatch,
  certificateInputSchema,
  certificatePatchSchema,
  certificateWorkflowSchema,
} from '@/domain/schemas'
import {
  CERTIFICATE_CATEGORIES,
  CERTIFICATE_WORKFLOWS,
  ORIGINAL_LOCATIONS,
  type Attachment,
  type AttachmentRow,
  type Certificate,
  type CertificateCategory,
  type CertificateRow,
  type CertificateWorkflow,
  type OriginalLocation,
} from '@/domain/types'
import { rowToAttachment } from './attachments'
import { type Executor, asText, asTextOrNull, boolToInt, buildUpdate, intToBool, validateWith, withTransaction } from './_shared'

export type { CertificateInput, CertificatePatch } from '@/domain/schemas'

const COLUMNS =
  'id, person_id, type_key, custom_type, category, number, title, issuing_authority, place_of_issue, training_centre, course_start_date, course_end_date, issue_date, expiry_date, no_expiry, revalidation_date, grade, workflow, original_location, original_location_note, superseded_by_id, notes, created_at, updated_at'
const SELECT = `SELECT ${COLUMNS} FROM certificate`
/** Soonest expiry first; "no expiry" and undated records last; then creation order. */
const ORDER = 'ORDER BY (expiry_date IS NULL) ASC, expiry_date ASC, created_at ASC, rowid ASC'

function oneOf<T extends string>(values: readonly T[], value: unknown, fallback: T): T {
  return (values as readonly unknown[]).includes(value) ? (value as T) : fallback
}

export function rowToCertificate(row: CertificateRow): Certificate {
  const noExpiry = intToBool(row.no_expiry)
  return {
    id: row.id,
    personId: row.person_id,
    typeKey: asTextOrNull(row.type_key),
    customType: asTextOrNull(row.custom_type),
    category: oneOf<CertificateCategory>(CERTIFICATE_CATEGORIES, row.category, 'other'),
    number: asText(row.number),
    title: asTextOrNull(row.title),
    issuingAuthority: asTextOrNull(row.issuing_authority),
    placeOfIssue: asTextOrNull(row.place_of_issue),
    trainingCentre: asTextOrNull(row.training_centre),
    courseStartDate: asTextOrNull(row.course_start_date),
    courseEndDate: asTextOrNull(row.course_end_date),
    issueDate: asTextOrNull(row.issue_date),
    expiryDate: noExpiry ? null : asTextOrNull(row.expiry_date),
    noExpiry,
    revalidationDate: asTextOrNull(row.revalidation_date),
    grade: asTextOrNull(row.grade),
    workflow: oneOf<CertificateWorkflow>(CERTIFICATE_WORKFLOWS, row.workflow, 'none'),
    originalLocation: oneOf<OriginalLocation>(ORIGINAL_LOCATIONS, row.original_location, 'with_me'),
    originalLocationNote: asTextOrNull(row.original_location_note),
    supersededById: asTextOrNull(row.superseded_by_id),
    notes: asTextOrNull(row.notes),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function certificateToRow(c: Certificate): CertificateRow {
  return {
    id: c.id,
    person_id: c.personId,
    type_key: c.typeKey,
    custom_type: c.customType,
    category: c.category,
    number: c.number,
    title: c.title,
    issuing_authority: c.issuingAuthority,
    place_of_issue: c.placeOfIssue,
    training_centre: c.trainingCentre,
    course_start_date: c.courseStartDate,
    course_end_date: c.courseEndDate,
    issue_date: c.issueDate,
    expiry_date: c.expiryDate,
    no_expiry: boolToInt(c.noExpiry),
    revalidation_date: c.revalidationDate,
    grade: c.grade,
    workflow: c.workflow,
    original_location: c.originalLocation,
    original_location_note: c.originalLocationNote,
    superseded_by_id: c.supersededById,
    notes: c.notes,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
  }
}

/** Checks the rules zod cannot see: a known preset key and no contradictory expiry fields. */
function checkSemantics(data: Pick<CertificatePatch, 'typeKey' | 'noExpiry' | 'expiryDate'>): void {
  const issues: string[] = []
  if (data.typeKey !== undefined && data.typeKey !== null && !isCertificatePresetKey(data.typeKey)) {
    issues.push(`typeKey: unknown preset "${data.typeKey}" (use customType for your own types)`)
  }
  if (data.noExpiry === true && typeof data.expiryDate === 'string') issues.push('expiryDate: must be empty when "No expiry" is set')
  if (issues.length) throw new ValidationError('Invalid certificate', issues)
}

export interface ListCertificatesOptions {
  /** Include renewed (superseded) records. Default false. */
  includeSuperseded?: boolean
}

/** A person's register: current records only unless `includeSuperseded`. */
export async function listCertificates(db: Executor, personId: string, options: ListCertificatesOptions = {}): Promise<Certificate[]> {
  const where = options.includeSuperseded ? 'WHERE person_id = ?' : 'WHERE person_id = ? AND superseded_by_id IS NULL'
  const rows = await db.query<CertificateRow>(`${SELECT} ${where} ${ORDER}`, [personId])
  return rows.map(rowToCertificate)
}

/** Every current (not superseded) record of every person: alerts, the dashboard, exports. */
export async function listActiveCertificates(db: Executor): Promise<Certificate[]> {
  const rows = await db.query<CertificateRow>(`${SELECT} WHERE superseded_by_id IS NULL ${ORDER}`)
  return rows.map(rowToCertificate)
}

export async function getCertificate(db: Executor, id: string): Promise<Certificate | null> {
  const rows = await db.query<CertificateRow>(`${SELECT} WHERE id = ?`, [id])
  const row = rows[0]
  return row ? rowToCertificate(row) : null
}

export async function requireCertificate(db: Executor, id: string): Promise<Certificate> {
  const cert = await getCertificate(db, id)
  if (!cert) throw new NotFoundError('certificate', id)
  return cert
}

/** Validates a `supersededById` link: an existing record of the same person, no cycles. */
async function checkSupersededLink(tx: Executor, id: string, personId: string, target: string | null | undefined): Promise<void> {
  if (target === undefined || target === null) return
  if (target === id) throw new ValidationError('Invalid certificate', ['supersededById: a record cannot supersede itself'])
  const newer = await getCertificate(tx, target)
  if (!newer) throw new ValidationError('Invalid certificate', ['supersededById: no such certificate'])
  if (newer.personId !== personId) throw new ValidationError('Invalid certificate', ['supersededById: belongs to another person'])
  // Walk the chain upwards from the newer record; meeting `id` again would close a loop.
  let cursor: string | null = newer.supersededById
  for (let steps = 0; cursor !== null && steps < 1000; steps += 1) {
    if (cursor === id) throw new ValidationError('Invalid certificate', ['supersededById: would create a renewal loop'])
    cursor = (await getCertificate(tx, cursor))?.supersededById ?? null
  }
}

/**
 * Creates a record. `category` defaults to the preset's category (else 'other'); `noExpiry`
 * stores no expiry date. Throws `ValidationError` (bad input or unknown preset key).
 */
export async function createCertificate(db: Executor, input: CertificateInput): Promise<Certificate> {
  const data = validateWith(certificateInputSchema, input, 'certificate')
  checkSemantics(data)
  const now = nowIso()
  const noExpiry = data.noExpiry ?? false
  const cert: Certificate = {
    id: newId(),
    personId: data.personId,
    typeKey: data.typeKey ?? null,
    customType: data.customType ?? null,
    category: data.category ?? getCertificatePreset(data.typeKey)?.category ?? 'other',
    number: data.number ?? '',
    title: data.title ?? null,
    issuingAuthority: data.issuingAuthority ?? null,
    placeOfIssue: data.placeOfIssue ?? null,
    trainingCentre: data.trainingCentre ?? null,
    courseStartDate: data.courseStartDate ?? null,
    courseEndDate: data.courseEndDate ?? null,
    issueDate: data.issueDate ?? null,
    expiryDate: noExpiry ? null : (data.expiryDate ?? null),
    noExpiry,
    revalidationDate: data.revalidationDate ?? null,
    grade: data.grade ?? null,
    workflow: data.workflow ?? 'none',
    originalLocation: data.originalLocation ?? 'with_me',
    originalLocationNote: data.originalLocationNote ?? null,
    supersededById: data.supersededById ?? null,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
  await withTransaction(db, async (tx) => {
    await checkSupersededLink(tx, cert.id, cert.personId, cert.supersededById)
    const row = certificateToRow(cert)
    const names = Object.keys(row)
    await tx.run(
      `INSERT INTO certificate (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
      names.map((name) => row[name as keyof CertificateRow]),
    )
  })
  return cert
}

/**
 * Partial patch (`undefined` = unchanged, `null` = cleared). Setting `noExpiry: true` clears the
 * expiry date; setting an `expiryDate` clears `noExpiry`. Throws `NotFoundError` / `ValidationError`.
 */
export async function updateCertificate(db: Executor, id: string, patch: CertificatePatch): Promise<Certificate> {
  const data = validateWith(certificatePatchSchema, patch, 'certificate')
  checkSemantics(data)
  return withTransaction(db, async (tx) => {
    const current = await requireCertificate(tx, id)
    await checkSupersededLink(tx, id, current.personId, data.supersededById)
    let noExpiry = data.noExpiry
    let expiryDate = data.expiryDate
    if (noExpiry === true) expiryDate = null
    else if (typeof expiryDate === 'string' && current.noExpiry && noExpiry === undefined) noExpiry = false
    const update = buildUpdate({
      table: 'certificate',
      set: {
        type_key: data.typeKey,
        custom_type: data.customType,
        category: data.category,
        number: data.number,
        title: data.title,
        issuing_authority: data.issuingAuthority,
        place_of_issue: data.placeOfIssue,
        training_centre: data.trainingCentre,
        course_start_date: data.courseStartDate,
        course_end_date: data.courseEndDate,
        issue_date: data.issueDate,
        expiry_date: expiryDate,
        no_expiry: noExpiry === undefined ? undefined : boolToInt(noExpiry),
        revalidation_date: data.revalidationDate,
        grade: data.grade,
        workflow: data.workflow,
        original_location: data.originalLocation,
        original_location_note: data.originalLocationNote,
        superseded_by_id: data.supersededById,
        notes: data.notes,
        updated_at: nowIso(),
      },
      whereValue: id,
    })
    if (update) await tx.run(update.sql, update.params)
    return requireCertificate(tx, id)
  })
}

/** Sets the stored workflow flag ("In renewal", "Submitted to agency", or back to none). */
export async function setCertificateWorkflow(db: Executor, id: string, workflow: CertificateWorkflow): Promise<Certificate> {
  return updateCertificate(db, id, { workflow: validateWith(certificateWorkflowSchema, workflow, 'workflow') })
}

/**
 * What the "Renew" form starts from: the old record's type, number, title, authority, place,
 * training centre, grade and where the original is kept. Dates, notes and the workflow flag
 * start empty (the new document has new dates).
 */
export function certificateRenewalDraft(old: Certificate): CertificateInput {
  return {
    personId: old.personId,
    typeKey: old.typeKey,
    customType: old.customType,
    category: old.category,
    number: old.number,
    title: old.title,
    issuingAuthority: old.issuingAuthority,
    placeOfIssue: old.placeOfIssue,
    trainingCentre: old.trainingCentre,
    grade: old.grade,
    noExpiry: old.noExpiry,
    originalLocation: old.originalLocation,
    originalLocationNote: old.originalLocationNote,
  }
}

export interface RenewResult {
  /** The old record, now superseded by `current` (its workflow flag is cleared). */
  previous: Certificate
  current: Certificate
}

/**
 * Renews a record: creates the new one from `certificateRenewalDraft(old)` overlaid with `values`
 * (normally the form), then marks the old one as superseded, in one transaction.
 * Throws `NotFoundError`, `ValidationError`, or `AppError('conflict')` when the record was
 * already renewed.
 */
export async function renewCertificate(db: Executor, id: string, values: CertificatePatch = {}): Promise<RenewResult> {
  const patch = validateWith(certificatePatchSchema, values, 'certificate')
  return withTransaction(db, async (tx) => {
    const old = await requireCertificate(tx, id)
    if (old.supersededById) {
      throw new AppError('conflict', `certificate ${id} was already renewed`, { id, supersededById: old.supersededById })
    }
    const { supersededById: _ignored, ...rest } = patch
    const draft = certificateRenewalDraft(old)
    // A new expiry date on a "No expiry" type means the new document does expire.
    if (typeof rest.expiryDate === 'string' && rest.noExpiry === undefined) draft.noExpiry = false
    const current = await createCertificate(tx, { ...draft, ...rest, personId: old.personId })
    await tx.run("UPDATE certificate SET superseded_by_id = ?, workflow = 'none', updated_at = ? WHERE id = ?", [current.id, nowIso(), id])
    return { previous: await requireCertificate(tx, id), current }
  })
}

/** Older versions of a record (what it renewed, and what those renewed), newest first. */
export async function getRenewalHistory(db: Executor, id: string): Promise<Certificate[]> {
  const columns = COLUMNS.split(', ')
    .map((c) => `c.${c}`)
    .join(', ')
  const rows = await db.query<CertificateRow & { depth: number }>(
    `WITH RECURSIVE older(id, depth) AS (
       SELECT id, 1 FROM certificate WHERE superseded_by_id = ?
       UNION
       SELECT c.id, older.depth + 1 FROM certificate c JOIN older ON c.superseded_by_id = older.id WHERE older.depth < 1000
     )
     SELECT ${columns}, older.depth AS depth FROM certificate c JOIN older ON older.id = c.id
     ORDER BY older.depth ASC, c.issue_date DESC, c.created_at DESC`,
    [id],
  )
  return rows.map(rowToCertificate)
}

/** Scan metadata of a record (front, back, pdf, …) in creation order. */
export async function listCertificateScans(db: Executor, id: string): Promise<Attachment[]> {
  const rows = await db.query<AttachmentRow>(
    "SELECT id, owner_table, owner_id, kind, file_name, mime, size_bytes, sha256, created_at FROM attachment WHERE owner_table = 'certificate' AND owner_id = ? ORDER BY created_at ASC, rowid ASC",
    [id],
  )
  return rows.map(rowToAttachment)
}

export interface DeleteCertificateResult {
  deleted: boolean
  /** Attachment rows removed with it; their files are the caller's to delete. */
  attachmentIds: string[]
}

/**
 * Deletes one record and its scans' metadata in one transaction. The renewal chain is kept
 * intact: the version it superseded is re-linked to the version that superseded it. So deleting
 * the current head makes the previous version current again, while deleting a middle or the oldest
 * version only removes it from the history (an old, expired version never comes back as current).
 * Prefer `deleteCertificateAndFiles` from `@/data/attachments`.
 */
export async function deleteCertificate(db: Executor, id: string): Promise<DeleteCertificateResult> {
  return withTransaction(db, async (tx) => {
    // Re-link before deleting: ON DELETE SET NULL would otherwise make the predecessor current.
    await tx.run(
      'UPDATE certificate SET superseded_by_id = (SELECT superseded_by_id FROM certificate WHERE id = ?), updated_at = ? WHERE superseded_by_id = ?',
      [id, nowIso(), id],
    )
    const scans = await tx.query<{ id: string }>("SELECT id FROM attachment WHERE owner_table = 'certificate' AND owner_id = ?", [id])
    await tx.run("DELETE FROM attachment WHERE owner_table = 'certificate' AND owner_id = ?", [id])
    const result = await tx.run('DELETE FROM certificate WHERE id = ?', [id])
    return { deleted: result.changes > 0, attachmentIds: scans.map((s) => s.id) }
  })
}

export const certificatesRepo = {
  list: listCertificates,
  listActive: listActiveCertificates,
  get: getCertificate,
  require: requireCertificate,
  create: createCertificate,
  update: updateCertificate,
  setWorkflow: setCertificateWorkflow,
  renewalDraft: certificateRenewalDraft,
  renew: renewCertificate,
  history: getRenewalHistory,
  listScans: listCertificateScans,
  delete: deleteCertificate,
}
