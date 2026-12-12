/**
 * Error types shared by the data layer. UI code switches on `code` to pick an i18n message
 * and never shows `message` verbatim; `message` is for logs and tests.
 */

export type AppErrorCode = 'not_found' | 'validation' | 'conflict' | 'database' | 'unsupported'

export class AppError extends Error {
  readonly code: AppErrorCode
  readonly details: Record<string, unknown>

  constructor(code: AppErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.details = details
  }
}

export class NotFoundError extends AppError {
  constructor(entity: string, id: string) {
    super('not_found', `${entity} ${id} not found`, { entity, id })
    this.name = 'NotFoundError'
  }
}

export class ValidationError extends AppError {
  readonly issues: readonly string[]

  constructor(message: string, issues: readonly string[] = [], details: Record<string, unknown> = {}) {
    super('validation', issues.length ? `${message}: ${issues.join('; ')}` : message, { ...details, issues })
    this.name = 'ValidationError'
    this.issues = issues
  }
}

export class DatabaseError extends AppError {
  readonly cause?: unknown

  constructor(message: string, cause?: unknown, details: Record<string, unknown> = {}) {
    super('database', message, details)
    this.name = 'DatabaseError'
    this.cause = cause
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError
}
