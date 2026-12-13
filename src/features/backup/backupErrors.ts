/**
 * Maps backup failures to i18n keys (backup namespace). `BackupError.message` is English for the
 * log only and is never shown.
 */
import { isBackupError, type BackupErrorCode, type IntegrityProblem } from '@/data/backup'

const CODE_KEYS: Record<BackupErrorCode, string> = {
  'not-a-backup': 'errors.notABackup',
  'password-required': 'errors.passwordRequired',
  'wrong-password': 'errors.wrongPassword',
  corrupt: 'errors.corrupt',
  integrity: 'errors.integrity',
  'newer-schema': 'errors.newerSchema',
  'invalid-row': 'errors.invalidRow',
  'restore-failed': 'errors.restoreFailed',
  storage: 'errors.storage',
  'invalid-name': 'errors.invalidName',
}

const PERMISSION_PATTERN = /permission|denied|not allowed|EACCES|EPERM|SecurityError/i

function causeText(err: unknown): string {
  if (!err || typeof err !== 'object') return ''
  const own = err instanceof Error ? err.message : ''
  const cause = (err as { cause?: unknown }).cause
  const inner = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : ''
  return `${own} ${inner}`
}

/** i18n key for any error thrown by the backup service. */
export function backupErrorKey(err: unknown): string {
  if (isBackupError(err)) {
    if (err.code === 'restore-failed' && err.details.restored === true) return 'errors.restoreFailedAfterReplace'
    if (err.code === 'storage' && PERMISSION_PATTERN.test(causeText(err))) return 'errors.permission'
    return CODE_KEYS[err.code]
  }
  if (err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'SecurityError' || PERMISSION_PATTERN.test(err.message))) {
    return 'errors.permission'
  }
  return 'errors.generic'
}

/** True when the user can fix the failure by typing the password (again). */
export function isPasswordError(err: unknown): boolean {
  return isBackupError(err, 'password-required') || isBackupError(err, 'wrong-password')
}

/** i18n key for one integrity problem code from `inspect()`. */
export function integrityProblemKey(problem: IntegrityProblem): string {
  return `integrity.problems.${problem}`
}
