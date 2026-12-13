/**
 * Field rules for the Me screens. Each reader turns typed text into the value to store or an
 * error key (`me:errors.*`). Pure, so the rules are tested without React. Invalid text is never
 * written: the autosaved field keeps the last good value and shows the error after the first blur.
 */
import { BLOOD_TYPES } from '@/domain/schemas'

export type MeErrorKey = 'required' | 'tooLong' | 'email' | 'phone' | 'number' | 'wholeNumber' | 'accountNumber' | 'swift'

export type MeRead<T> = { ok: true; value: T } | { ok: false; error: MeErrorKey }

const ok = <T>(value: T): MeRead<T> => ({ ok: true, value })
const fail = (error: MeErrorKey): MeRead<never> => ({ ok: false, error })

/** Optional free text: blank stores null. */
export function readOptional(max: number): (raw: string) => MeRead<string | null> {
  return (raw) => {
    const v = raw.trim()
    if (!v) return ok(null)
    return v.length > max ? fail('tooLong') : ok(v)
  }
}

/** Text that must not be blank (names). */
export function readRequired(max: number): (raw: string) => MeRead<string> {
  return (raw) => {
    const v = raw.trim()
    if (!v) return fail('required')
    return v.length > max ? fail('tooLong') : ok(v)
  }
}

/** Text stored as a string, blank allowed (person name and rank are never null). */
export function readText(max: number): (raw: string) => MeRead<string> {
  return (raw) => {
    const v = raw.trim()
    return v.length > max ? fail('tooLong') : ok(v)
  }
}

/** One "@", a dot in the domain, no spaces (same shape as `emailSchema`). */
export function readEmail(raw: string): MeRead<string | null> {
  const v = raw.trim()
  if (!v) return ok(null)
  if (v.length > 200) return fail('tooLong')
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? ok(v) : fail('email')
}

/** Digits, spaces and + ( ) - . / only, 3 to 40 characters (same shape as `phoneSchema`). */
export function readPhone(raw: string): MeRead<string | null> {
  const v = raw.trim().replace(/\s+/g, ' ')
  if (!v) return ok(null)
  return /^[+()0-9 ./-]{3,40}$/.test(v) && /\d/.test(v) ? ok(v) : fail('phone')
}

/** A measurement (height, weight, GRT, kW): decimal point or comma, 0 to `max`. Blank stores null. */
export function readMeasure(max: number): (raw: string) => MeRead<number | null> {
  return (raw) => {
    const v = raw.trim().replace(/\s+/g, '').replace(',', '.')
    if (!v) return ok(null)
    if (!/^\d+(\.\d+)?$/.test(v)) return fail('number')
    const n = Number(v)
    return Number.isFinite(n) && n >= 0 && n <= max ? ok(n) : fail('number')
  }
}

/** Whole numbers 0 to `max` (leave days, target months). Blank stores null. */
export function readWhole(max: number): (raw: string) => MeRead<number | null> {
  return (raw) => {
    const v = raw.trim()
    if (!v) return ok(null)
    if (!/^\d{1,6}$/.test(v)) return fail('wholeNumber')
    const n = Number(v)
    return n <= max ? ok(n) : fail('wholeNumber')
  }
}

/** Account numbers: letters, digits, spaces and "-" (same rule as `bankAccountFormSchema`). */
export function readAccountNumber(raw: string): MeRead<string | null> {
  const v = raw.trim()
  if (!v) return ok(null)
  return /^[A-Za-z0-9 -]{1,64}$/.test(v) ? ok(v) : fail('accountNumber')
}

/** SWIFT/BIC: 8 or 11 letters or digits, stored in capitals. */
export function readSwift(raw: string): MeRead<string | null> {
  const v = raw.trim().replace(/\s+/g, '').toUpperCase()
  if (!v) return ok(null)
  return /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v) ? ok(v) : fail('swift')
}

/** Shown in a field after a number is stored: `172` not `172.0`, blank for null. */
export function showNumber(value: number | null): string {
  return value === null ? '' : String(value)
}

// Choices ------------------------------------------------------------------------------------

/** The sex choices, stored as these English words (free text column; the CV prints them). */
export const SEX_VALUES = ['Male', 'Female', 'Not stated'] as const
export type SexValue = (typeof SEX_VALUES)[number]

/** Matches stored free text to a choice (case-insensitive); null when it is something else or empty. */
export function sexChoice(stored: string | null): SexValue | null {
  const v = stored?.trim().toLowerCase()
  if (!v) return null
  return SEX_VALUES.find((s) => s.toLowerCase() === v) ?? null
}

/** Blood types offered (stored as written in `BLOOD_TYPES`), plus "Unknown". */
export const BLOOD_TYPE_VALUES = [...BLOOD_TYPES, 'Unknown'] as const
export type BloodTypeValue = (typeof BLOOD_TYPE_VALUES)[number]

export function bloodTypeChoice(stored: string | null): BloodTypeValue | null {
  const v = stored?.trim().toUpperCase()
  if (!v) return null
  return BLOOD_TYPE_VALUES.find((b) => b.toUpperCase() === v) ?? null
}

/** `A-` is shown with a true minus sign (U+2212) so it reads clearly next to the plus. */
export function bloodTypeLabel(value: string): string {
  return value.replace(/-$/, '−')
}

/** `tel:` link for a stored phone number (spaces and punctuation other than "+" removed). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^+0-9]/g, '')}`
}
