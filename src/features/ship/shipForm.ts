/**
 * Field rules for the Ship tab. Each reader turns the typed text into the value to store or an
 * error key (`ship:errors.*`). Pure, so the rules are tested without React.
 */
import { callSignSchema, imoSchema, mmsiSchema } from '@/domain/schemas'
import type { Ymd } from '@/domain/types'
import { compareYmd, isValidYmd } from '@/domain/ymd'
import { normalizeCallSign, normalizeImo } from '@/lib/text'

export type ReadResult<T> = { ok: true; value: T } | { ok: false; error: ShipErrorKey }

export type ShipErrorKey =
  | 'nameRequired'
  | 'tooLong'
  | 'imo'
  | 'mmsi'
  | 'callSign'
  | 'date'
  | 'months'
  | 'plannedBeforeSignOn'
  | 'signOffBeforeSignOn'

const ok = <T>(value: T): ReadResult<T> => ({ ok: true, value })
const fail = (error: ShipErrorKey): ReadResult<never> => ({ ok: false, error })

export function readName(raw: string): ReadResult<string> {
  const v = raw.trim()
  if (!v) return fail('nameRequired')
  return v.length > 200 ? fail('tooLong') : ok(v)
}

/** Optional free text (flag, type, rank, notes): blank stores null. */
export function readOptionalText(max: number): (raw: string) => ReadResult<string | null> {
  return (raw) => {
    const v = raw.trim()
    if (!v) return ok(null)
    return v.length > max ? fail('tooLong') : ok(v)
  }
}

/** Rank is stored as text (never null). */
export function readRank(raw: string): ReadResult<string> {
  const v = raw.trim()
  return v.length > 100 ? fail('tooLong') : ok(v)
}

/** `IMO 9074729` and `9074729` are both accepted; the check digit must match. */
export function readImo(raw: string): ReadResult<string | null> {
  if (!raw.trim()) return ok(null)
  const digits = normalizeImo(raw)
  return digits && imoSchema.safeParse(digits).success ? ok(digits) : fail('imo')
}

export function readMmsi(raw: string): ReadResult<string | null> {
  const v = raw.replace(/\s+/g, '')
  if (!v) return ok(null)
  return mmsiSchema.safeParse(v).success ? ok(v) : fail('mmsi')
}

export function readCallSign(raw: string): ReadResult<string | null> {
  const v = normalizeCallSign(raw)
  if (!v) return ok(null)
  return callSignSchema.safeParse(v).success ? ok(v) : fail('callSign')
}

/**
 * Typed dates: `2026-10-01`, and the forms a numeric keypad can produce (Android number pads
 * often have no hyphen): `20261001`, `2026 10 01`, `2026.10.01`, `2026/10/01`. Stored as `YYYY-MM-DD`.
 */
export function normalizeDateText(raw: string): string {
  const v = raw.trim()
  const digits = /^(\d{4})(\d{2})(\d{2})$/.exec(v)
  if (digits) return `${digits[1]}-${digits[2]}-${digits[3]}`
  const parts = /^(\d{4})[\s./-]+(\d{1,2})[\s./-]+(\d{1,2})$/.exec(v)
  if (parts) return `${parts[1]}-${parts[2]!.padStart(2, '0')}-${parts[3]!.padStart(2, '0')}`
  return v
}

export function readDate(raw: string): ReadResult<Ymd | null> {
  const v = normalizeDateText(raw)
  if (!v) return ok(null)
  return isValidYmd(v) ? ok(v) : fail('date')
}

/** A date that may not fall before another (planned sign-off vs sign-on). */
export function readDateNotBefore(earliest: Ymd | null, error: ShipErrorKey): (raw: string) => ReadResult<Ymd | null> {
  return (raw) => {
    const r = readDate(raw)
    if (!r.ok || r.value === null || !earliest) return r
    return compareYmd(r.value, earliest) < 0 ? fail(error) : r
  }
}

/** Whole months, 0 to 60 (the repository's limit). */
export function readMonths(raw: string): ReadResult<number | null> {
  const v = raw.trim()
  if (!v) return ok(null)
  if (!/^\d{1,2}$/.test(v)) return fail('months')
  const n = Number(v)
  return n >= 0 && n <= 60 ? ok(n) : fail('months')
}
