import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { AppError, NotFoundError, ValidationError } from '@/domain/errors'
import { certificateFormSchema } from '@/domain/schemas'
import { makeTestDb, seedPerson } from '@/test/utils'
import { addAttachment, listAllAttachments } from './attachments'
import {
  certificateRenewalDraft,
  certificatesRepo,
  createCertificate,
  deleteCertificate,
  getCertificate,
  getRenewalHistory,
  listActiveCertificates,
  listCertificateScans,
  listCertificates,
  renewCertificate,
  setCertificateWorkflow,
  updateCertificate,
} from './certificates'
import { deletePerson } from './persons'

let db: SqlJsDatabase
let personId: string

beforeEach(async () => {
  db = await makeTestDb()
  personId = (await seedPerson(db)).id
})
afterEach(async () => {
  await db.close()
})

describe('certificatesRepo: create and read', () => {
  it('creates with defaults; the category comes from the preset', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'passport', number: 'P0000000A', issueDate: '2020-01-10', expiryDate: '2030-01-09' })
    expect(c).toMatchObject({
      typeKey: 'passport',
      customType: null,
      category: 'identity',
      number: 'P0000000A',
      noExpiry: false,
      workflow: 'none',
      originalLocation: 'with_me',
      supersededById: null,
    })
    expect(await getCertificate(db, c.id)).toEqual(c)
    expect(await getCertificate(db, 'missing')).toBeNull()
    await expect(certificatesRepo.require(db, 'missing')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('custom types default to "other" unless a category is given; drafts may be empty', async () => {
    expect(await createCertificate(db, { personId, customType: 'Ship handling course' })).toMatchObject({ category: 'other', typeKey: null, number: '' })
    expect((await createCertificate(db, { personId, customType: 'Crane course', category: 'company' })).category).toBe('company')
  })

  it('stores every field of the brief', async () => {
    const full = {
      personId,
      typeKey: 'bt',
      customType: null,
      category: 'stcw' as const,
      number: 'BT-0000000',
      title: 'Basic training',
      issuingAuthority: 'Sample Maritime Training Centre',
      placeOfIssue: 'Sample City',
      trainingCentre: 'Sample Maritime Training Centre',
      courseStartDate: '2024-01-08',
      courseEndDate: '2024-01-12',
      issueDate: '2024-01-12',
      expiryDate: '2029-01-11',
      revalidationDate: '2028-07-01',
      grade: 'STCW VI/1',
      workflow: 'submitted_to_agency' as const,
      originalLocation: 'other' as const,
      originalLocationNote: 'Locker at the training centre',
      notes: 'Sample note',
    }
    const c = await createCertificate(db, full)
    const { personId: _p, ...rest } = full
    expect(await getCertificate(db, c.id)).toMatchObject(rest)
  })

  it('"No expiry" stores no expiry date and rejects one given together with it', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'yellow_fever', number: 'YF-1', noExpiry: true })
    expect(c).toMatchObject({ noExpiry: true, expiryDate: null })
    await expect(createCertificate(db, { personId, typeKey: 'yellow_fever', noExpiry: true, expiryDate: '2030-01-01' })).rejects.toBeInstanceOf(ValidationError)
  })

  it('lists current records soonest expiry first, "No expiry" last; listActive spans persons', async () => {
    const other = (await seedPerson(db, { fullName: 'Other' })).id
    const late = await createCertificate(db, { personId, typeKey: 'sirb', expiryDate: '2030-01-01' })
    const none = await createCertificate(db, { personId, typeKey: 'yellow_fever', noExpiry: true })
    const soon = await createCertificate(db, { personId, typeKey: 'medical', expiryDate: '2027-01-01' })
    const theirs = await createCertificate(db, { personId: other, typeKey: 'coc', expiryDate: '2028-01-01' })
    expect((await listCertificates(db, personId)).map((c) => c.id)).toEqual([soon.id, late.id, none.id])
    expect((await listActiveCertificates(db)).map((c) => c.id)).toEqual([soon.id, theirs.id, late.id, none.id])
  })
})

describe('certificatesRepo: update', () => {
  it('patches fields; setting noExpiry clears the date; a new expiry date clears noExpiry', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'coc', number: 'A', expiryDate: '2030-01-01' })
    expect(await updateCertificate(db, c.id, { number: 'B', grade: 'OIC-NW' })).toMatchObject({ number: 'B', grade: 'OIC-NW', expiryDate: '2030-01-01' })
    expect(await updateCertificate(db, c.id, { noExpiry: true })).toMatchObject({ noExpiry: true, expiryDate: null })
    expect(await updateCertificate(db, c.id, { expiryDate: '2031-05-05' })).toMatchObject({ noExpiry: false, expiryDate: '2031-05-05' })
    expect(await updateCertificate(db, c.id, { grade: null })).toMatchObject({ grade: null })
    expect(await updateCertificate(db, c.id, {})).toMatchObject({ number: 'B' })
  })

  it('sets and clears the workflow flag', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'coc' })
    expect((await setCertificateWorkflow(db, c.id, 'in_renewal')).workflow).toBe('in_renewal')
    expect((await setCertificateWorkflow(db, c.id, 'submitted_to_agency')).workflow).toBe('submitted_to_agency')
    expect((await setCertificateWorkflow(db, c.id, 'none')).workflow).toBe('none')
    await expect(setCertificateWorkflow(db, c.id, 'lost' as never)).rejects.toBeInstanceOf(ValidationError)
  })

  it('rejects unknown ids, unknown presets and bad dates', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'coc' })
    await expect(updateCertificate(db, 'missing', { number: 'x' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(updateCertificate(db, c.id, { typeKey: 'not_a_preset' })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateCertificate(db, c.id, { expiryDate: '2030-02-30' })).rejects.toBeInstanceOf(ValidationError)
    await expect(updateCertificate(db, c.id, { category: 'secret' as never })).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('certificatesRepo: renewal', () => {
  it('renews: a new record pre-filled from the old one; the old one is hidden and linked', async () => {
    const old = await createCertificate(db, {
      personId,
      typeKey: 'coc',
      number: 'COC-1',
      title: 'Officer in charge of a navigational watch',
      grade: 'OIC-NW',
      issuingAuthority: 'Example Maritime Authority',
      issueDate: '2021-01-01',
      expiryDate: '2026-01-01',
      workflow: 'in_renewal',
      notes: 'old note',
      originalLocation: 'agency',
    })
    const { previous, current } = await renewCertificate(db, old.id, { number: 'COC-2', issueDate: '2025-12-01', expiryDate: '2030-12-01' })
    expect(current).toMatchObject({
      typeKey: 'coc',
      number: 'COC-2',
      title: 'Officer in charge of a navigational watch',
      grade: 'OIC-NW',
      issuingAuthority: 'Example Maritime Authority',
      originalLocation: 'agency',
      issueDate: '2025-12-01',
      expiryDate: '2030-12-01',
      workflow: 'none',
      notes: null,
      supersededById: null,
    })
    expect(previous).toMatchObject({ id: old.id, supersededById: current.id, workflow: 'none', number: 'COC-1' })
    expect((await listCertificates(db, personId)).map((c) => c.id)).toEqual([current.id])
    expect((await listCertificates(db, personId, { includeSuperseded: true })).map((c) => c.id).sort()).toEqual([old.id, current.id].sort())
    expect((await listActiveCertificates(db)).map((c) => c.id)).toEqual([current.id])
    expect((await getRenewalHistory(db, current.id)).map((c) => c.id)).toEqual([old.id])
  })

  it('keeps the whole chain in history, newest first; renewing twice is a conflict', async () => {
    const v1 = await createCertificate(db, { personId, typeKey: 'passport', number: 'P1', issueDate: '2010-01-01', expiryDate: '2020-01-01' })
    const { current: v2 } = await renewCertificate(db, v1.id, { number: 'P2', issueDate: '2019-12-01', expiryDate: '2029-12-01' })
    const { current: v3 } = await renewCertificate(db, v2.id, { number: 'P3', issueDate: '2026-01-01', expiryDate: '2036-01-01' })
    expect((await getRenewalHistory(db, v3.id)).map((c) => c.number)).toEqual(['P2', 'P1'])
    expect(await getRenewalHistory(db, v1.id)).toEqual([])
    await expect(renewCertificate(db, v1.id)).rejects.toMatchObject({ code: 'conflict' })
    await expect(renewCertificate(db, v1.id)).rejects.toBeInstanceOf(AppError)
    await expect(renewCertificate(db, 'missing')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('a "No expiry" type renewed with an expiry date becomes an expiring record', async () => {
    const old = await createCertificate(db, { personId, typeKey: 'yellow_fever', noExpiry: true })
    const { current } = await renewCertificate(db, old.id, { expiryDate: '2035-01-01' })
    expect(current).toMatchObject({ noExpiry: false, expiryDate: '2035-01-01' })
  })

  it('deleting the renewal makes the previous version current again', async () => {
    const old = await createCertificate(db, { personId, typeKey: 'coc', number: 'A' })
    const { current } = await renewCertificate(db, old.id, { number: 'B' })
    expect((await deleteCertificate(db, current.id)).deleted).toBe(true)
    expect((await getCertificate(db, old.id))?.supersededById).toBeNull()
    expect((await listCertificates(db, personId)).map((c) => c.id)).toEqual([old.id])
  })

  describe('deleting from a renewal chain (2016 → 2021 → 2026 → 2031)', () => {
    async function chain() {
      const v1 = await createCertificate(db, { personId, typeKey: 'coc', number: 'C1', issueDate: '2016-01-01', expiryDate: '2021-01-01' })
      const { current: v2 } = await renewCertificate(db, v1.id, { number: 'C2', issueDate: '2021-01-01', expiryDate: '2026-01-01' })
      const { current: v3 } = await renewCertificate(db, v2.id, { number: 'C3', issueDate: '2026-01-01', expiryDate: '2031-01-01' })
      const { current: v4 } = await renewCertificate(db, v3.id, { number: 'C4', issueDate: '2031-01-01', expiryDate: '2036-01-01' })
      return { v1, v2, v3, v4 }
    }

    it('deleting the head makes the previous version current', async () => {
      const { v1, v2, v3, v4 } = await chain()
      await deleteCertificate(db, v4.id)
      expect((await listCertificates(db, personId)).map((c) => c.id)).toEqual([v3.id])
      expect((await getRenewalHistory(db, v3.id)).map((c) => c.id)).toEqual([v2.id, v1.id])
    })

    it('deleting a middle version keeps one current record and the rest of the history', async () => {
      const { v1, v3, v4, v2 } = await chain()
      expect((await deleteCertificate(db, v2.id)).deleted).toBe(true)
      expect((await listCertificates(db, personId)).map((c) => c.id)).toEqual([v4.id])
      expect((await listActiveCertificates(db)).map((c) => c.id)).toEqual([v4.id])
      expect((await getCertificate(db, v1.id))?.supersededById).toBe(v3.id)
      expect((await getRenewalHistory(db, v4.id)).map((c) => c.id)).toEqual([v3.id, v1.id])
    })

    it('deleting the oldest version leaves the chain otherwise unchanged', async () => {
      const { v1, v2, v3, v4 } = await chain()
      await deleteCertificate(db, v1.id)
      expect((await listCertificates(db, personId)).map((c) => c.id)).toEqual([v4.id])
      expect((await getRenewalHistory(db, v4.id)).map((c) => c.id)).toEqual([v3.id, v2.id])
    })

    it('deleting every version but the head, one by one, never revives an old one', async () => {
      const { v1, v2, v3, v4 } = await chain()
      for (const v of [v3, v1, v2]) {
        await deleteCertificate(db, v.id)
        expect((await listCertificates(db, personId)).map((c) => c.id)).toEqual([v4.id])
      }
      expect(await getRenewalHistory(db, v4.id)).toEqual([])
    })
  })

  it('renewal draft copies identity fields only', async () => {
    const old = await createCertificate(db, { personId, typeKey: 'bt', number: 'BT-1', trainingCentre: 'Sample Centre', issueDate: '2020-01-01', expiryDate: '2025-01-01', notes: 'n' })
    const draft = certificateRenewalDraft(old)
    expect(draft).toMatchObject({ personId, typeKey: 'bt', number: 'BT-1', trainingCentre: 'Sample Centre' })
    expect(draft).not.toHaveProperty('issueDate')
    expect(draft).not.toHaveProperty('expiryDate')
    expect(draft).not.toHaveProperty('notes')
  })

  it('validates a hand-set supersededById: exists, same person, not itself, no loops', async () => {
    const other = (await seedPerson(db, { fullName: 'Other' })).id
    const a = await createCertificate(db, { personId, typeKey: 'coc' })
    const b = await createCertificate(db, { personId, typeKey: 'coc' })
    const theirs = await createCertificate(db, { personId: other, typeKey: 'coc' })
    await expect(updateCertificate(db, a.id, { supersededById: a.id })).rejects.toThrow(/itself/)
    await expect(updateCertificate(db, a.id, { supersededById: 'nope' })).rejects.toThrow(/no such/)
    await expect(updateCertificate(db, a.id, { supersededById: theirs.id })).rejects.toThrow(/another person/)
    await updateCertificate(db, a.id, { supersededById: b.id })
    await expect(updateCertificate(db, b.id, { supersededById: a.id })).rejects.toThrow(/loop/)
    await expect(createCertificate(db, { personId, typeKey: 'coc', supersededById: theirs.id })).rejects.toBeInstanceOf(ValidationError)
  })
})

describe('certificatesRepo: delete and scans', () => {
  it('deletes the record and its scan metadata in one go and returns the scan ids', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'passport' })
    const keep = await createCertificate(db, { personId, typeKey: 'sirb' })
    const front = await addAttachment(db, { ownerTable: 'certificate', ownerId: c.id, kind: 'front', fileName: 'front.jpg', mime: 'image/jpeg' })
    const back = await addAttachment(db, { ownerTable: 'certificate', ownerId: c.id, kind: 'back', fileName: 'back.jpg', mime: 'image/jpeg' })
    const kept = await addAttachment(db, { ownerTable: 'certificate', ownerId: keep.id, kind: 'pdf', fileName: 'x.pdf', mime: 'application/pdf' })
    expect((await listCertificateScans(db, c.id)).map((a) => a.kind)).toEqual(['front', 'back'])
    const result = await deleteCertificate(db, c.id)
    expect(result.deleted).toBe(true)
    expect(result.attachmentIds.sort()).toEqual([front.id, back.id].sort())
    expect((await listAllAttachments(db)).map((a) => a.id)).toEqual([kept.id])
    expect(await deleteCertificate(db, c.id)).toEqual({ deleted: false, attachmentIds: [] })
  })

  it('deleting the person removes their certificates and the scans metadata', async () => {
    const c = await createCertificate(db, { personId, typeKey: 'passport' })
    await addAttachment(db, { ownerTable: 'certificate', ownerId: c.id, kind: 'front', fileName: 'f.jpg' })
    await addAttachment(db, { ownerTable: 'person', ownerId: personId, kind: 'photo', fileName: 'p.jpg' })
    await deletePerson(db, personId)
    expect(await listAllAttachments(db)).toEqual([])
    expect(await db.query('SELECT COUNT(*) AS n FROM certificate')).toEqual([{ n: 0 }])
  })
})

describe('certificateFormSchema', () => {
  const base = { typeKey: 'passport', number: 'P0000000A', issueDate: '2020-01-10', expiryDate: '2030-01-09' }
  it('accepts a complete record and "No expiry" without a date', () => {
    expect(certificateFormSchema.safeParse(base).success).toBe(true)
    expect(certificateFormSchema.safeParse({ ...base, expiryDate: null, noExpiry: true }).success).toBe(true)
    expect(certificateFormSchema.safeParse({ ...base, typeKey: null, customType: 'Crane course' }).success).toBe(true)
  })
  it('requires a type, a number, an issue date and an expiry date (or No expiry), in order', () => {
    const issues = (v: unknown): string[] => {
      const r = certificateFormSchema.safeParse(v)
      return r.success ? [] : r.error.issues.map((i) => i.path.join('.'))
    }
    expect(issues({ ...base, typeKey: null })).toEqual(['typeKey'])
    expect(issues({ ...base, number: '  ' })).toEqual(['number'])
    expect(issues({ ...base, issueDate: undefined })).toEqual(['issueDate'])
    expect(issues({ ...base, expiryDate: null })).toEqual(['expiryDate'])
    expect(issues({ ...base, expiryDate: '2019-01-01' })).toEqual(['expiryDate'])
    expect(issues({ ...base, courseStartDate: '2020-01-05', courseEndDate: '2020-01-01' })).toEqual(['courseEndDate'])
  })
})
