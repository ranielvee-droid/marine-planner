import { AppError } from '@/domain/errors'

/**
 * Stable reasons for attachment failures (the UI maps them to i18n text, `certificates:scanErrors.<reason>`).
 * - `too_large`         over the size cap even after compression (`details.limitBytes`, `details.sizeBytes`)
 * - `unsupported_type`  not a JPEG, PNG, WebP, HEIC-decoded image or PDF
 * - `decode_failed`     the image could not be read or re-encoded
 * - `invalid_id`        an id that is not a safe file name
 * - `storage`           the file system / IndexedDB refused
 */
export type AttachmentErrorReason = 'too_large' | 'unsupported_type' | 'decode_failed' | 'invalid_id' | 'storage'

export class AttachmentError extends AppError {
  readonly reason: AttachmentErrorReason
  readonly cause?: unknown

  constructor(reason: AttachmentErrorReason, message: string, details: Record<string, unknown> = {}, cause?: unknown) {
    super(reason === 'storage' ? 'database' : 'validation', message, { ...details, reason })
    this.name = 'AttachmentError'
    this.reason = reason
    this.cause = cause
  }
}

export function isAttachmentError(err: unknown, reason?: AttachmentErrorReason): err is AttachmentError {
  return err instanceof AttachmentError && (reason === undefined || err.reason === reason)
}
