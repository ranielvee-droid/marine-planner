/**
 * Field rules for the Ship tab. Each reader turns the typed text into the value to store or an
 * error key (`ship:errors.*`). Pure, so the rules are tested without React.
 */
import { callSignSchema, imoSchema, mmsiSchema } from '@/domain/schemas'
import type { Ymd } from '@/domain/types'
import { compareYmd, isValidYmd } from '@/domain/ymd'
import { normalizeTypedDate } from '@/lib/dates'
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
  | 'measure'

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

/** Typed dates, stored as `YYYY-MM-DD`: the accepted forms live in `lib/dates.normalizeTypedDate`. */
export const normalizeDateText = normalizeTypedDate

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

/** Gross tonnage or main engine kW: a number 0 to 1 000 000 (decimal point or comma); blank stores null. */
export function readMeasure(raw: string): ReadResult<number | null> {
  const v = raw.trim().replace(/[\s_]/g, '').replace(',', '.')
  if (!v) return ok(null)
  if (!/^\d+(\.\d+)?$/.test(v)) return fail('measure')
  const n = Number(v)
  return Number.isFinite(n) && n <= 1_000_000 ? ok(n) : fail('measure')
}

/** A stored measure shown in a field: `32000`, blank for null. */
export function showMeasure(value: number | null): string {
  return value === null ? '' : String(value)
}
