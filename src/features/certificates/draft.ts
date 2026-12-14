import { certificateFormSchema } from '@/domain/schemas'
import type { Ymd } from '@/domain/types'
import { isValidYmd } from '@/domain/ymd'

/** What the create step and the Renew sheet ask for before a record exists. */
export interface CertificateDraft {
  typeKey: string | null
  customType: string | null
  number: string
  issueDate: Ymd | null
  expiryDate: Ymd | null
  noExpiry: boolean
}

/** Field → i18n key (namespace `certificates`) of the message to show under it. */
export type DraftErrors = Partial<Record<'type' | 'number' | 'issueDate' | 'expiryDate', string>>

/** The document number rule (required, at most 100 characters): an i18n key, or null when it is fine. */
export function numberError(raw: string): 'fields.numberRequired' | 'fields.tooLong' | null {
  const number = raw.trim()
  if (!number) return 'fields.numberRequired'
  return number.length > 100 ? 'fields.tooLong' : null
}

/**
 * The create rules: a type (preset or own label), a number, a date of issue, and an expiry date
 * unless "No expiry", not before the issue date. Every field is checked at once (all messages show
 * together); `certificateFormSchema` is the final gate. Returns i18n keys per field.
 */
export function validateDraft(draft: CertificateDraft): DraftErrors {
  const errors: DraftErrors = {}
  const custom = draft.customType?.trim() ?? ''
  if (!draft.typeKey && !custom) errors.type = 'create.typeRequired'
  else if (custom.length > 200) errors.type = 'fields.tooLong'
  const number = draft.number.trim()
  const badNumber = numberError(draft.number)
  if (badNumber) errors.number = badNumber
  if (!isValidYmd(draft.issueDate)) errors.issueDate = 'fields.issueRequired'
  if (!draft.noExpiry) {
    if (!isValidYmd(draft.expiryDate)) errors.expiryDate = 'fields.expiryRequired'
    else if (draft.issueDate && isValidYmd(draft.issueDate) && draft.expiryDate < draft.issueDate) errors.expiryDate = 'fields.expiryBeforeIssue'
  }
  if (Object.keys(errors).length > 0) return errors
  const result = certificateFormSchema.safeParse({
    typeKey: draft.typeKey,
    customType: draft.customType,
    number,
    issueDate: draft.issueDate,
    expiryDate: draft.noExpiry ? undefined : draft.expiryDate,
    noExpiry: draft.noExpiry,
  })
  return result.success ? {} : { type: 'create.typeRequired' }
}
