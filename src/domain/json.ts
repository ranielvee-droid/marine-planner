/** JSON helpers that never throw: used for `*_json` columns and the error log. */

export type JsonParseResult = { ok: true; value: unknown } | { ok: false; error: string }

export function tryParseJson(text: string | null | undefined): JsonParseResult {
  if (typeof text !== 'string') return { ok: false, error: 'not a string' }
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export interface SafeStringifyOptions {
  /** Longest output accepted; longer output is replaced by a truncated preview object. */
  maxLength?: number
}

function toSerializable(value: unknown, seen: WeakSet<object>): unknown {
  if (value === undefined) return null
  if (value === null) return null
  const t = typeof value
  if (t === 'bigint') return `${String(value)}n`
  if (t === 'function') return '[Function]'
  if (t === 'symbol') return String(value)
  if (t !== 'object') return value
  const obj = value as object
  if (seen.has(obj)) return '[Circular]'
  if (obj instanceof Date) return Number.isNaN(obj.getTime()) ? null : obj.toISOString()
  if (obj instanceof Error) {
    return { name: obj.name, message: obj.message, stack: obj.stack ?? null }
  }
  if (obj instanceof Uint8Array) return { bytes: obj.byteLength }
  if (obj instanceof ArrayBuffer) return { bytes: obj.byteLength }
  seen.add(obj)
  if (obj instanceof Map) return Array.from(obj.entries()).map((e) => toSerializable(e, seen))
  if (obj instanceof Set) return Array.from(obj.values()).map((e) => toSerializable(e, seen))
  if (Array.isArray(obj)) return obj.map((e) => toSerializable(e, seen))
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) out[k] = toSerializable(v, seen)
  return out
}

/**
 * `JSON.stringify` that copes with circular references, errors, bigint, typed arrays and
 * functions, and caps the output length. Never throws; the result is always valid JSON.
 */
export function safeJsonStringify(value: unknown, options: SafeStringifyOptions = {}): string {
  const maxLength = options.maxLength ?? 16_000
  let text: string
  try {
    text = JSON.stringify(toSerializable(value, new WeakSet()))
  } catch {
    text = JSON.stringify(String(value))
  }
  if (text === undefined) text = 'null'
  if (text.length > maxLength) {
    return JSON.stringify({ truncated: true, length: text.length, preview: text.slice(0, Math.max(0, maxLength - 80)) })
  }
  return text
}

/** Deep clone for plain JSON data (settings defaults, blocks). */
export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}
