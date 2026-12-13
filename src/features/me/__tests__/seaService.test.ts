// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { assignmentSpan, serviceSpan, totalServiceDays } from '../seaService'

describe('sea service', () => {
  it('counts both the sign-on and the sign-off day', () => {
    expect(serviceSpan('2026-10-01', '2026-10-01', '2026-12-12')).toEqual({ days: 1, months: 0, remainderDays: 1 })
  })

  it('splits a span into calendar months and days', () => {
    expect(serviceSpan('2026-10-01', '2027-03-31', '2027-06-01')).toEqual({ days: 182, months: 6, remainderDays: 0 })
    expect(serviceSpan('2026-01-31', '2026-03-10', '2026-06-01')).toMatchObject({ months: 1, remainderDays: 11 })
  })

  it('runs a current contract to today and refuses reversed or unknown spans', () => {
    expect(serviceSpan('2026-10-29', null, '2026-12-12')?.days).toBe(45)
    expect(serviceSpan('2026-12-20', null, '2026-12-12')).toBeNull()
    expect(serviceSpan(null, null, '2026-12-12')).toBeNull()
    expect(assignmentSpan({ signOnDate: '2026-01-01', signOffDate: null, isCurrent: false }, '2026-12-12')).toBeNull()
  })

  it('adds up every contract with a known length', () => {
    const total = totalServiceDays(
      [
        { signOnDate: '2026-01-01', signOffDate: '2026-01-10', isCurrent: false },
        { signOnDate: '2026-12-01', signOffDate: null, isCurrent: true },
        { signOnDate: null, signOffDate: null, isCurrent: false },
      ],
      '2026-12-12',
    )
    expect(total).toBe(10 + 12)
  })
})
