import { afterEach, describe, expect, it, vi } from 'vitest'
import { isUuid, newId, nowIso, uuidFromBytes } from './ids'

describe('newId', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns RFC 4122 v4 UUIDs', () => {
    const id = newId()
    expect(isUuid(id)).toBe(true)
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('does not repeat across many calls', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => newId()))
    expect(ids.size).toBe(2000)
  })

  it('falls back to getRandomValues when randomUUID is missing', () => {
    const getRandomValues = vi.fn((arr: Uint8Array) => {
      for (let i = 0; i < arr.length; i++) arr[i] = i * 16
      return arr
    })
    vi.stubGlobal('crypto', { getRandomValues })
    const id = newId()
    expect(getRandomValues).toHaveBeenCalledTimes(1)
    expect(isUuid(id)).toBe(true)
  })

  it('falls back to Math.random when no crypto exists at all', () => {
    vi.stubGlobal('crypto', undefined)
    const a = newId()
    const b = newId()
    expect(isUuid(a)).toBe(true)
    expect(a).not.toBe(b)
  })
})

describe('uuidFromBytes', () => {
  it('sets the version and variant bits', () => {
    const id = uuidFromBytes(new Uint8Array(16))
    expect(id).toBe('00000000-0000-4000-8000-000000000000')
  })

  it('rejects short input', () => {
    expect(() => uuidFromBytes(new Uint8Array(4))).toThrow(RangeError)
  })
})

describe('isUuid', () => {
  it('rejects non-UUID values', () => {
    expect(isUuid('not-a-uuid')).toBe(false)
    expect(isUuid(42)).toBe(false)
    expect(isUuid(null)).toBe(false)
  })
})

describe('nowIso', () => {
  it('formats as ISO 8601 UTC with milliseconds', () => {
    expect(nowIso(new Date(Date.UTC(2026, 11, 12, 15, 4, 5, 6)))).toBe('2026-12-12T15:04:05.006Z')
    expect(nowIso()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  })
})
