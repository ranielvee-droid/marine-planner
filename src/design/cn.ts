export type ClassValue = string | number | false | null | undefined | ClassValue[] | Record<string, boolean | null | undefined>

/** Joins class names; skips falsy values; flattens arrays; `{ cls: condition }` objects include keys whose value is truthy. */
export function cn(...values: ClassValue[]): string {
  const out: string[] = []
  const walk = (value: ClassValue): void => {
    if (!value && value !== 0) return
    if (typeof value === 'string' || typeof value === 'number') {
      out.push(String(value))
    } else if (Array.isArray(value)) {
      for (const item of value) walk(item)
    } else if (typeof value === 'object') {
      for (const [key, on] of Object.entries(value)) if (on) out.push(key)
    }
  }
  for (const value of values) walk(value)
  return out.join(' ')
}
