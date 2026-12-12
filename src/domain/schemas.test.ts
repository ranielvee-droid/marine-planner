import { describe, expect, it } from 'vitest'
import { assignmentInputSchema, formatZodIssues, imoSchema, isValidImo, rowSchemas, shipFormSchema, watchBlocksSchema, ymdSchema } from './schemas'

describe('IMO numbers', () => {
  it('validates the check digit', () => {
    expect(isValidImo('9074729')).toBe(true)
    expect(isValidImo('9074720')).toBe(false)
    expect(isValidImo('1234567')).toBe(true) // 1·7+2·6+3·5+4·4+5·3+6·2 = 77 → 7
    expect(isValidImo('1234568')).toBe(false)
    expect(isValidImo('907472')).toBe(false)
    expect(isValidImo('IMO9074729')).toBe(false)
  })

  it('reports a readable issue', () => {
    const result = imoSchema.safeParse('9074720')
    expect(result.success).toBe(false)
    if (!result.success) expect(formatZodIssues(result.error)[0]).toContain('check digit')
  })
})

describe('shipFormSchema', () => {
  it('requires a name and accepts blank optional identifiers', () => {
    expect(shipFormSchema.safeParse({ name: '  ', imo: '' }).success).toBe(false)
    const ok = shipFormSchema.safeParse({ name: ' MV Example ', imo: '', mmsi: null, callSign: undefined })
    expect(ok.success).toBe(true)
    if (ok.success) expect(ok.data.name).toBe('MV Example')
    expect(shipFormSchema.safeParse({ name: 'MV Example', mmsi: '12345' }).success).toBe(false)
    expect(shipFormSchema.safeParse({ name: 'MV Example', mmsi: '123456789', callSign: 'ABCD' }).success).toBe(true)
  })
})

describe('ymdSchema / assignmentInputSchema', () => {
  it('rejects impossible dates and out-of-range contract lengths', () => {
    expect(ymdSchema.safeParse('2026-02-30').success).toBe(false)
    expect(assignmentInputSchema.safeParse({ personId: 'p', shipId: 's', contractMonths: 61 }).success).toBe(false)
    expect(assignmentInputSchema.safeParse({ personId: 'p', shipId: 's', contractMonths: 6.5 }).success).toBe(false)
    expect(assignmentInputSchema.safeParse({ personId: 'p', shipId: 's', signOnDate: null, notes: null }).success).toBe(true)
  })
})

describe('watchBlocksSchema', () => {
  it('rejects overlapping, inverted or out-of-day blocks', () => {
    expect(watchBlocksSchema.safeParse([{ startMin: 0, endMin: 240 }, { startMin: 720, endMin: 960 }]).success).toBe(true)
    expect(watchBlocksSchema.safeParse([{ startMin: 0, endMin: 300 }, { startMin: 240, endMin: 480 }]).success).toBe(false)
    expect(watchBlocksSchema.safeParse([{ startMin: 480, endMin: 480 }]).success).toBe(false)
    expect(watchBlocksSchema.safeParse([{ startMin: 1200, endMin: 1500 }]).success).toBe(false)
    expect(watchBlocksSchema.safeParse([{ startMin: 1200, endMin: 1440 }]).success).toBe(true)
  })
})

describe('row schemas', () => {
  it('strip unknown columns and require the stored ones', () => {
    const row = rowSchemas.person.safeParse({ id: 'a', full_name: 'X', rank: '', created_at: 't', updated_at: 't', extra: 1 })
    expect(row.success).toBe(true)
    if (row.success) expect('extra' in row.data).toBe(false)
    expect(rowSchemas.ship_assignment.safeParse({ id: 'a', person_id: 'p', ship_id: 's', rank: '', is_current: 2 }).success).toBe(false)
  })
})
