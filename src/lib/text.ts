/** Identifier normalisation and validation for ship particulars. */

const IMO_PREFIX = /^imo[\s:.-]*/i
const IMO_WEIGHTS = [7, 6, 5, 4, 3, 2] as const

/** `IMO 9074729`, `imo:9074729`, ` 9074729 ` → `9074729`; anything that is not seven digits → null. */
export function normalizeImo(input: string): string | null {
  const stripped = input.trim().replace(IMO_PREFIX, '').trim()
  return /^\d{7}$/.test(stripped) ? stripped : null
}

/**
 * IMO check digit: the first six digits times 7,6,5,4,3,2; the last digit of the sum
 * must equal the seventh digit. A leading zero is rejected (no such numbers are issued).
 */
export function isValidImo(imo: string): boolean {
  const digits = normalizeImo(imo)
  if (!digits || digits.startsWith('0')) return false
  let sum = 0
  for (let i = 0; i < IMO_WEIGHTS.length; i++) sum += Number(digits[i]) * IMO_WEIGHTS[i]!
  return sum % 10 === Number(digits[6])
}

/** MMSI: exactly nine digits. */
export function isValidMmsi(mmsi: string): boolean {
  return /^\d{9}$/.test(mmsi.trim())
}

/** Upper-case, no surrounding or inner whitespace. */
export function normalizeCallSign(input: string): string {
  return input.replace(/\s+/g, '').toUpperCase()
}

/** `Third Officer — Deck/Nav` → `third-officer-deck-nav`; diacritics are stripped. */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
