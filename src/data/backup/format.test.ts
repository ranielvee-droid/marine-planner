import { describe, expect, it } from 'vitest'
import {
  BACKUP_DELETE_ORDER,
  BACKUP_TABLES,
  BackupError,
  assertSafeFileName,
  backupFileName,
  compareBackupNamesNewestFirst,
  detectContainer,
  isBackupError,
  isBackupFileName,
  isSafeFileName,
  manifestSchema,
  parseBackupFileDate,
  uniqueBackupFileName,
} from './format'

const validManifest = {
  format: 'seafarer-assistant-backup',
  formatVersion: 1,
  appVersion: '0.1.0',
  schemaVersion: 1,
  createdAt: '2026-12-12T15:04:05.000Z',
  device: { id: 'dev-1', name: 'Tablet' },
  counts: { person: 1, ship: 2 },
  attachments: 0,
  dataSha256: 'a'.repeat(64),
}

describe('backup format', () => {
  it('whitelists exactly the backup tables, parents first, and deletes children first', () => {
    expect(BACKUP_TABLES).toEqual([
      'person',
      'ship',
      'ship_assignment',
      'watch_schedule',
      'app_setting',
      'attachment',
      'person_profile',
      'next_of_kin',
      'employer',
      'bank_account',
      'certificate',
      'sea_service_entry',
      'home_leave_plan',
      'lsa_item',
      'lsa_due',
      'lsa_service_log',
      'checklist_template',
      'checklist_template_item',
      'checklist_record',
      'checklist_record_item',
      'defect',
      'ship_certificate',
    ])
    expect(BACKUP_DELETE_ORDER.indexOf('lsa_due')).toBeLessThan(BACKUP_DELETE_ORDER.indexOf('lsa_item'))
    expect(BACKUP_DELETE_ORDER.indexOf('defect')).toBeLessThan(BACKUP_DELETE_ORDER.indexOf('checklist_record_item'))
    expect(BACKUP_DELETE_ORDER.indexOf('lsa_item')).toBeLessThan(BACKUP_DELETE_ORDER.indexOf('ship'))
    expect(BACKUP_DELETE_ORDER.indexOf('home_leave_plan')).toBeLessThan(BACKUP_DELETE_ORDER.indexOf('ship_assignment'))
    expect(BACKUP_DELETE_ORDER.indexOf('certificate')).toBeLessThan(BACKUP_DELETE_ORDER.indexOf('person'))
    expect(BACKUP_TABLES).not.toContain('error_log')
    expect(BACKUP_TABLES).not.toContain('backup_log')
    expect(BACKUP_DELETE_ORDER.indexOf('watch_schedule')).toBeLessThan(BACKUP_DELETE_ORDER.indexOf('ship_assignment'))
    expect(BACKUP_DELETE_ORDER.indexOf('ship_assignment')).toBeLessThan(BACKUP_DELETE_ORDER.indexOf('person'))
  })

  it('names files in UTC as YYYYMMDD-HHmmss', () => {
    expect(backupFileName(new Date('2026-12-12T15:04:05.678Z'))).toBe('seafarer-assistant-backup-20261212-150405.seabak')
    expect(backupFileName('2027-01-01T00:00:00Z')).toBe('seafarer-assistant-backup-20270101-000000.seabak')
    expect(() => backupFileName('not a date')).toThrow(RangeError)
  })

  it('parses the time back from a name and rejects other names', () => {
    expect(parseBackupFileDate('seafarer-assistant-backup-20261212-150405.seabak')).toBe('2026-12-12T15:04:05.000Z')
    expect(parseBackupFileDate('seafarer-assistant-backup-20261212-150405-2.seabak')).toBe('2026-12-12T15:04:05.000Z')
    expect(parseBackupFileDate('seafarer-assistant-backup-20261332-150405.seabak')).toBeNull()
    expect(parseBackupFileDate('seafarer-assistant-backup-20261212-250405.seabak')).toBeNull()
    expect(isBackupFileName('notes.txt')).toBe(false)
    expect(isBackupFileName('seafarer-assistant-backup-20261212-150405.zip')).toBe(false)
  })

  it('makes names unique with a numeric suffix and sorts newest first', () => {
    const a = 'seafarer-assistant-backup-20261212-150405.seabak'
    expect(uniqueBackupFileName(a, [])).toBe(a)
    expect(uniqueBackupFileName(a, [a])).toBe('seafarer-assistant-backup-20261212-150405-2.seabak')
    expect(uniqueBackupFileName(a, [a, 'seafarer-assistant-backup-20261212-150405-2.seabak'])).toBe('seafarer-assistant-backup-20261212-150405-3.seabak')
    const names = ['seafarer-assistant-backup-20261210-000000.seabak', 'seafarer-assistant-backup-20261212-000000.seabak', 'seafarer-assistant-backup-20261211-000000.seabak']
    expect([...names].sort(compareBackupNamesNewestFirst)).toEqual([names[1], names[2], names[0]])
  })

  it('rejects path syntax in file names', () => {
    expect(isSafeFileName('seafarer-assistant-backup-20261212-150405.seabak')).toBe(true)
    for (const bad of ['../x.seabak', 'a/b.seabak', '.hidden', '', 'a..b', 'a\\b']) expect(isSafeFileName(bad)).toBe(false)
    expect(() => assertSafeFileName('../etc/passwd')).toThrow(BackupError)
  })

  it('detects the container from its magic bytes', () => {
    expect(detectContainer(new Uint8Array([0x50, 0x4b, 3, 4, 0]))).toBe('zip')
    expect(detectContainer(new TextEncoder().encode('SEABAK1xxxx'))).toBe('encrypted')
    expect(detectContainer(new TextEncoder().encode('SEABAK'))).toBe('unknown')
    expect(detectContainer(new Uint8Array([]))).toBe('unknown')
    expect(detectContainer(new TextEncoder().encode('{"a":1}'))).toBe('unknown')
  })

  it('validates manifests', () => {
    expect(manifestSchema.safeParse(validManifest).success).toBe(true)
    expect(manifestSchema.safeParse({ ...validManifest, format: 'other' }).success).toBe(false)
    expect(manifestSchema.safeParse({ ...validManifest, formatVersion: 2 }).success).toBe(false)
    expect(manifestSchema.safeParse({ ...validManifest, dataSha256: 'xyz' }).success).toBe(false)
    expect(manifestSchema.safeParse({ ...validManifest, counts: { person: -1 } }).success).toBe(false)
    expect(manifestSchema.safeParse({ ...validManifest, createdAt: '12/12/2026' }).success).toBe(false)
  })

  it('types errors by code', () => {
    const err = new BackupError('wrong-password', 'nope')
    expect(isBackupError(err)).toBe(true)
    expect(isBackupError(err, 'wrong-password')).toBe(true)
    expect(isBackupError(err, 'corrupt')).toBe(false)
    expect(isBackupError(new Error('x'))).toBe(false)
  })
})
