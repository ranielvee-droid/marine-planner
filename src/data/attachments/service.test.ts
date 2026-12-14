import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBackupService } from '@/data/backup'
import { sha256Hex } from '@/data/backup/crypto'
import { MemoryBackupStore } from '@/data/backup/storage'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { addAttachment, getAttachment, listAllAttachments } from '@/data/repositories/attachments'
import { createCertificate, getCertificate, listCertificateScans } from '@/data/repositories/certificates'
import { getPersonProfile } from '@/data/repositories/personProfiles'
import { ValidationError } from '@/domain/errors'
import { encodePlaceholderPng } from '@/lib/placeholderImage'
import { makeTestDb, seedPerson } from '@/test/utils'
import {
  attachmentBackupDeps,
  cleanupOrphans,
  clearProfilePhoto,
  deleteAttachmentFile,
  deleteCertificateAndFiles,
  deletePersonAndFiles,
  findOrphans,
  genericAttachmentFileName,
  readAttachmentFile,
  replaceAttachmentFile,
  saveAttachmentFile,
  saveCertificateScan,
  setProfilePhoto,
  verifyAttachmentFile,
} from './service'
import { type AttachmentFileStore, MemoryAttachmentStore } from './store'

let db: SqlJsDatabase
let store: MemoryAttachmentStore
let personId: string

const front = encodePlaceholderPng({ width: 64, height: 40, lines: ['SAMPLE', 'FRONT'] })
const back = encodePlaceholderPng({ width: 64, height: 40, lines: ['SAMPLE', 'BACK'] })
const pdf = new TextEncoder().encode('%PDF-1.7 sample')

beforeEach(async () => {
  db = await makeTestDb()
  store = new MemoryAttachmentStore()
  personId = (await seedPerson(db)).id
})
afterEach(async () => {
  await db.close()
})

async function certWithScans(): Promise<{ id: string; scanIds: string[] }> {
  const cert = await createCertificate(db, { personId, typeKey: 'passport', number: 'P0000000A' })
  const a = await saveCertificateScan(db, store, { certificateId: cert.id, kind: 'front', bytes: front, fileName: 'front.png', mime: 'image/png' })
  const b = await saveCertificateScan(db, store, { certificateId: cert.id, kind: 'back', bytes: back, fileName: 'back.png', mime: 'image/png' })
  const c = await saveCertificateScan(db, store, { certificateId: cert.id, kind: 'pdf', bytes: pdf, fileName: 'p.pdf', mime: 'application/pdf' })
  return { id: cert.id, scanIds: [a.id, b.id, c.id] }
}

describe('saving and reading', () => {
  it('stores bytes and metadata with size and SHA-256', async () => {
    const { id, scanIds } = await certWithScans()
    const scans = await listCertificateScans(db, id)
    expect(scans.map((s) => s.kind)).toEqual(['front', 'back', 'pdf'])
    expect(scans[0]).toMatchObject({ ownerTable: 'certificate', ownerId: id, mime: 'image/png', sizeBytes: front.length, sha256: await sha256Hex(front) })
    const read = await readAttachmentFile(db, store, scanIds[0] ?? '')
    expect(Array.from(read?.bytes ?? [])).toEqual(Array.from(front))
    expect(await verifyAttachmentFile(db, store, scanIds[0] ?? '')).toBe(true)
    store.files.set(scanIds[0] ?? '', Uint8Array.from([1]))
    expect(await verifyAttachmentFile(db, store, scanIds[0] ?? '')).toBe(false)
    expect(await readAttachmentFile(db, store, 'missing')).toBeNull()
  })

  it('stores a generic file name, never the picked one (R2-13)', async () => {
    const cert = await createCertificate(db, { personId, typeKey: 'passport' })
    const a = await saveCertificateScan(db, store, { certificateId: cert.id, kind: 'pdf', bytes: pdf, fileName: 'passport_P1234567A.pdf', mime: 'application/pdf' })
    const b = await saveCertificateScan(db, store, { certificateId: cert.id, kind: 'front', bytes: front, fileName: 'Sample Officer passport.png', mime: 'image/png' })
    const photo = await setProfilePhoto(db, store, personId, { bytes: front, fileName: 'IMG_Sample_Officer.jpg', mime: 'image/jpeg' })
    expect([a.fileName, b.fileName, photo.fileName]).toEqual(['pdf.pdf', 'front.png', 'photo.jpg'])
    expect((await listAllAttachments(db)).map((x) => x.fileName).join(' ')).not.toMatch(/P1234567A|Sample/)
    expect(genericAttachmentFileName('back', null, 'x.JPEG')).toBe('back.jpeg')
    expect(genericAttachmentFileName('back', 'application/octet-stream', 'noext')).toBe('back.bin')
    expect(genericAttachmentFileName('../evil', 'image/jpeg; q=1')).toBe('evil.jpg')
  })

  it('removes the file again when the metadata is refused', async () => {
    await expect(saveAttachmentFile(db, store, { ownerTable: 'certificate; DROP', ownerId: 'x', kind: 'front', fileName: 'f', bytes: front })).rejects.toBeInstanceOf(ValidationError)
    expect(store.files.size).toBe(0)
  })

  it('a failing file write stores no metadata', async () => {
    const failing: AttachmentFileStore = { ...store, kind: 'memory', write: async () => Promise.reject(new Error('disk full')), read: store.read.bind(store), remove: store.remove.bind(store), list: store.list.bind(store) }
    await expect(saveAttachmentFile(db, failing, { ownerTable: 'certificate', ownerId: 'x', kind: 'front', fileName: 'f', bytes: front })).rejects.toThrow('disk full')
    expect(await listAllAttachments(db)).toEqual([])
  })

  it('replaces an attachment of the same kind (row and file)', async () => {
    const { id, scanIds } = await certWithScans()
    const replaced = await replaceAttachmentFile(db, store, { ownerTable: 'certificate', ownerId: id, kind: 'front', bytes: back, fileName: 'new.png', mime: 'image/png' })
    expect((await listCertificateScans(db, id)).map((s) => s.kind).sort()).toEqual(['back', 'front', 'pdf'])
    expect(store.files.has(scanIds[0] ?? '')).toBe(false)
    expect(store.files.has(replaced.id)).toBe(true)
  })
})

describe('deleting leaves no orphans', () => {
  it('deleting a certificate deletes its scans rows and files', async () => {
    const { id, scanIds } = await certWithScans()
    const other = await certWithScans()
    const result = await deleteCertificateAndFiles(db, store, id)
    expect(result).toMatchObject({ deleted: true, failedFiles: [] })
    expect(result.attachmentIds.sort()).toEqual([...scanIds].sort())
    for (const scan of scanIds) {
      expect(await getAttachment(db, scan)).toBeNull()
      expect(store.files.has(scan)).toBe(false)
    }
    expect(await getCertificate(db, id)).toBeNull()
    expect([...store.files.keys()].sort()).toEqual([...other.scanIds].sort())
    expect(await findOrphans(db, store)).toEqual({ rowsWithoutOwner: [], filesWithoutRow: [], rowsWithoutFile: [] })
  })

  it('a file that cannot be deleted is reported and left for cleanup', async () => {
    const { id, scanIds } = await certWithScans()
    const stubborn: AttachmentFileStore = { kind: 'memory', write: store.write.bind(store), read: store.read.bind(store), list: store.list.bind(store), remove: async () => Promise.reject(new Error('busy')) }
    const result = await deleteCertificateAndFiles(db, stubborn, id)
    expect(result.failedFiles.sort()).toEqual([...scanIds].sort())
    const cleaned = await cleanupOrphans(db, store)
    expect(cleaned.filesWithoutRow.sort()).toEqual([...scanIds].sort())
    expect(cleaned.removedFiles).toBe(3)
    expect(store.files.size).toBe(0)
  })

  it('deleting a person removes every attachment file of theirs (certificates and photo)', async () => {
    await certWithScans()
    await setProfilePhoto(db, store, personId, { bytes: front, fileName: 'me.png', mime: 'image/png' })
    const otherPerson = (await seedPerson(db, { fullName: 'Other' })).id
    const kept = await saveAttachmentFile(db, store, { ownerTable: 'person', ownerId: otherPerson, kind: 'photo', bytes: back, fileName: 'o.png' })
    const result = await deletePersonAndFiles(db, store, personId)
    expect(result.deleted).toBe(true)
    expect(result.attachmentIds).toHaveLength(4)
    expect([...store.files.keys()]).toEqual([kept.id])
    expect((await listAllAttachments(db)).map((a) => a.id)).toEqual([kept.id])
  })

  it('cleanupOrphans removes rows whose owner is gone and files without rows; reports missing files', async () => {
    const { id } = await certWithScans()
    // Simulate an older bug or a crash: owner gone, rows and files left.
    await db.run('DELETE FROM certificate WHERE id = ?', [id])
    await store.write('stray', Uint8Array.from([1]))
    await addAttachment(db, { id: 'nofile', ownerTable: 'person', ownerId: personId, kind: 'photo', fileName: 'x.jpg' })
    await addAttachment(db, { id: 'future', ownerTable: 'study_note', ownerId: 'x', kind: 'photo', fileName: 'x.jpg' })
    const report = await findOrphans(db, store)
    expect(report.rowsWithoutOwner).toHaveLength(3)
    expect(report.filesWithoutRow).toEqual(['stray'])
    expect(report.rowsWithoutFile.sort()).toEqual(['future', 'nofile'])
    const result = await cleanupOrphans(db, store)
    expect(result.removedRows).toBe(3)
    expect(store.files.size).toBe(0)
    // Rows of unknown owner tables (a newer app) and rows missing only their file are kept.
    expect((await listAllAttachments(db)).map((a) => a.id).sort()).toEqual(['future', 'nofile'])
    expect(await cleanupOrphans(db, store)).toMatchObject({ removedRows: 0, removedFiles: 0 })
  })
})

describe('clean-up while a scan is being saved', () => {
  it('never removes a file written moments ago whose row is not inserted yet', async () => {
    const { id } = await createCertificate(db, { personId, typeKey: 'passport', number: 'P0000000A', issueDate: '2020-01-01', expiryDate: '2030-01-01' })
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const slowDb = new Proxy(db, {
      get(target, prop, receiver) {
        const v = Reflect.get(target, prop, receiver)
        if (prop === 'run' && typeof v === 'function') return async (...a: unknown[]) => { await gate; return (v as (...x: unknown[]) => unknown).apply(target, a) }
        return typeof v === 'function' ? v.bind(target) : v
      },
    })
    const saving = saveCertificateScan(slowDb, store, { certificateId: id, kind: 'front', bytes: front, fileName: 'f.png', mime: 'image/png' })
    // The file write follows an async SHA-256; wait for it rather than one macrotask (flaky under load).
    await vi.waitFor(() => expect(store.files.size).toBe(1), { timeout: 2000 })
    const result = await cleanupOrphans(db, store)
    expect(result.removedFiles).toBe(0)
    release()
    const saved = await saving
    expect(await store.read(saved.id)).not.toBeNull()
  })
})

describe('profile photo', () => {
  it('sets, replaces and clears the photo and its profile link', async () => {
    const first = await setProfilePhoto(db, store, personId, { bytes: front, fileName: 'a.png', mime: 'image/png' })
    expect((await getPersonProfile(db, personId))?.photoAttachmentId).toBe(first.id)
    const second = await setProfilePhoto(db, store, personId, { bytes: back, fileName: 'b.png', mime: 'image/png' })
    expect((await getPersonProfile(db, personId))?.photoAttachmentId).toBe(second.id)
    expect([...store.files.keys()]).toEqual([second.id])
    await clearProfilePhoto(db, store, personId)
    expect((await getPersonProfile(db, personId))?.photoAttachmentId).toBeNull()
    expect(store.files.size).toBe(0)
    expect(await deleteAttachmentFile(db, store, second.id)).toMatchObject({ deleted: false })
  })
})

describe('backup round trip with attachments', () => {
  it('backup → restore on a fresh install gives identical bytes and hashes', async () => {
    const { scanIds } = await certWithScans()
    const photo = await setProfilePhoto(db, store, personId, { bytes: front, fileName: 'me.png', mime: 'image/png' })
    const backups = new MemoryBackupStore()
    const now = () => new Date('2026-12-13T08:00:00.000Z')
    const service = createBackupService(db, { store: backups, attachmentStore: store, appVersion: () => '0.2.0', now })
    const { manifest } = await service.backupNow()
    expect(manifest.attachments).toBe(4)
    const bytes = await service.readBackup((await service.listBackups())[0]?.fileName ?? '')

    const fresh = await makeTestDb()
    const freshFiles = new MemoryAttachmentStore()
    await freshFiles.write('leftover', Uint8Array.from([7]))
    try {
      const target = createBackupService(fresh, { store: new MemoryBackupStore(), attachmentStore: freshFiles, appVersion: () => '0.2.0', now })
      await target.restoreFrom(bytes)
      for (const id of [...scanIds, photo.id]) {
        const original = await store.read(id)
        const restored = await freshFiles.read(id)
        expect(restored, id).not.toBeNull()
        expect(Array.from(restored ?? [])).toEqual(Array.from(original ?? []))
        expect(await verifyAttachmentFile(fresh, freshFiles, id)).toBe(true)
      }
      // Files that belonged to the replaced data are gone.
      expect(await freshFiles.read('leftover')).toBeNull()
      expect((await getPersonProfile(fresh, personId))?.photoAttachmentId).toBe(photo.id)
    } finally {
      await fresh.close()
    }
  })

  it('attachmentBackupDeps reads and writes through the store', async () => {
    const deps = attachmentBackupDeps(store)
    await deps.writeAttachment('x1', front)
    expect(Array.from((await deps.readAttachment({ id: 'x1' })) ?? [])).toEqual(Array.from(front))
    expect(await deps.readAttachment({ id: 'none' })).toBeNull()
  })

  it('attachmentStore: null leaves files out of the backup', async () => {
    await certWithScans()
    const service = createBackupService(db, { store: new MemoryBackupStore(), attachmentStore: null, appVersion: () => '0.2.0' })
    expect((await service.backupNow()).manifest.attachments).toBe(0)
  })
})
