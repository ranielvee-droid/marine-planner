import { describe, expect, it } from 'vitest'
import { cloneJson, safeJsonStringify, tryParseJson } from './json'

describe('tryParseJson', () => {
  it('parses valid JSON and reports invalid input without throwing', () => {
    expect(tryParseJson('{"a":1}')).toEqual({ ok: true, value: { a: 1 } })
    expect(tryParseJson('{oops')).toMatchObject({ ok: false })
    expect(tryParseJson(null)).toMatchObject({ ok: false, error: 'not a string' })
  })
})

describe('safeJsonStringify', () => {
  it('handles circular references, errors, bigint and functions', () => {
    const circular: Record<string, unknown> = { name: 'loop' }
    circular.self = circular
    const text = safeJsonStringify({ circular, err: new Error('boom'), big: 10n, fn: () => 1, when: new Date(Date.UTC(2026, 0, 1)) })
    const parsed = JSON.parse(text) as Record<string, unknown>
    expect((parsed.circular as Record<string, unknown>).self).toBe('[Circular]')
    expect((parsed.err as Record<string, unknown>).message).toBe('boom')
    expect(parsed.big).toBe('10n')
    expect(parsed.fn).toBe('[Function]')
    expect(parsed.when).toBe('2026-01-01T00:00:00.000Z')
  })

  it('summarises binary data and caps the length', () => {
    expect(JSON.parse(safeJsonStringify(new Uint8Array(5)))).toEqual({ bytes: 5 })
    const long = safeJsonStringify({ text: 'x'.repeat(500) }, { maxLength: 200 })
    expect(long.length).toBeLessThanOrEqual(200 + 60)
    expect(JSON.parse(long)).toMatchObject({ truncated: true })
  })

  it('always yields valid JSON', () => {
    expect(safeJsonStringify(undefined)).toBe('null')
    expect(JSON.parse(safeJsonStringify(new Map([['a', 1]])))).toEqual([['a', 1]])
  })
})

describe('cloneJson', () => {
  it('deep clones plain data', () => {
    const src = { a: { b: [1, 2] } }
    const copy = cloneJson(src)
    expect(copy).toEqual(src)
    expect(copy.a).not.toBe(src.a)
  })
})
