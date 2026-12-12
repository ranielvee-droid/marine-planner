/**
 * Identifiers and timestamps (docs/architecture.md §4.1).
 * Every row uses `id TEXT PRIMARY KEY` holding a UUID v4 and ISO 8601 UTC timestamps.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Formats 16 random bytes as a RFC 4122 version-4 UUID (sets the version and variant bits). */
export function uuidFromBytes(bytes: Uint8Array): string {
  if (bytes.length < 16) throw new RangeError('uuidFromBytes: need at least 16 bytes')
  const b = Uint8Array.from(bytes.subarray(0, 16))
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * New UUID v4. Uses `crypto.randomUUID()` when present, then `crypto.getRandomValues()`,
 * and finally `Math.random()` (uniqueness only; IDs never need to be secret).
 */
export function newId(): string {
  const c: Crypto | undefined = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  return uuidFromBytes(bytes)
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

/** Current instant as an ISO 8601 UTC string (`2026-12-12T15:04:05.000Z`). */
export function nowIso(now: Date = new Date()): string {
  return now.toISOString()
}
