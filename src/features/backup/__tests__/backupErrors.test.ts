import { describe, expect, it } from 'vitest'

import { BackupError } from '@/data/backup'
import { i18n, initI18n } from '@/i18n'

import { backupErrorKey, integrityProblemKey, isPasswordError } from '../backupErrors'

describe('backupErrorKey', () => {
  it('maps each BackupError code to its message', () => {
    expect(backupErrorKey(new BackupError('wrong-password', 'x'))).toBe('errors.wrongPassword')
    expect(backupErrorKey(new BackupError('newer-schema', 'x'))).toBe('errors.newerSchema')
    expect(backupErrorKey(new BackupError('corrupt', 'x'))).toBe('errors.corrupt')
    expect(backupErrorKey(new BackupError('not-a-backup', 'x'))).toBe('errors.notABackup')
    expect(backupErrorKey(new BackupError('storage', 'disk full'))).toBe('errors.storage')
  })

  it('recognises permission failures inside storage errors and plain errors', () => {
    expect(backupErrorKey(new BackupError('storage', 'Could not save', {}, new Error('Permission denied')))).toBe('errors.permission')
    const denied = new Error('nope')
    denied.name = 'NotAllowedError'
    expect(backupErrorKey(denied)).toBe('errors.permission')
  })

  it('tells "replaced but migrate failed" apart from a rolled-back restore', () => {
    expect(backupErrorKey(new BackupError('restore-failed', 'x'))).toBe('errors.restoreFailed')
    expect(backupErrorKey(new BackupError('restore-failed', 'x', { restored: true }))).toBe('errors.restoreFailedAfterReplace')
  })

  it('falls back to a generic message and flags password errors', () => {
    expect(backupErrorKey(new Error('boom'))).toBe('errors.generic')
    expect(backupErrorKey('weird')).toBe('errors.generic')
    expect(isPasswordError(new BackupError('password-required', 'x'))).toBe(true)
    expect(isPasswordError(new BackupError('corrupt', 'x'))).toBe(false)
  })

  it('has English text for every key it can return', async () => {
    await initI18n('en')
    const codes = ['not-a-backup', 'password-required', 'wrong-password', 'corrupt', 'integrity', 'newer-schema', 'invalid-row', 'restore-failed', 'storage', 'invalid-name'] as const
    const keys = [...codes.map((c) => backupErrorKey(new BackupError(c, 'x'))), 'errors.restoreFailedAfterReplace', 'errors.permission', 'errors.generic']
    for (const key of keys) expect(i18n.exists(`backup:${key}`), key).toBe(true)
    expect(i18n.exists(`backup:${integrityProblemKey('checksum-mismatch')}`)).toBe(true)
  })
})
