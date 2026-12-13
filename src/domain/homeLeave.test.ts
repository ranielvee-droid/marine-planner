import { describe, expect, it } from 'vitest'
import { homeLeaveSummary, leaveEndDate } from './homeLeave'

const plan = (over: Partial<Parameters<typeof homeLeaveSummary>[0]> = {}) => ({
  leaveStartDate: '2027-04-02',
  plannedLeaveDays: 60,
  leaveEndDate: null,
  targetJoiningDate: '2027-06-15',
  ...over,
})

describe('home leave', () => {
  it('derives the end from start + planned days (inclusive), an explicit end wins', () => {
    expect(leaveEndDate(plan())).toBe('2027-05-31')
    expect(leaveEndDate(plan({ plannedLeaveDays: 1 }))).toBe('2027-04-02')
    expect(leaveEndDate(plan({ leaveEndDate: '2027-05-10' }))).toBe('2027-05-10')
    expect(leaveEndDate(plan({ plannedLeaveDays: 0 }))).toBeNull()
    expect(leaveEndDate(plan({ leaveStartDate: null }))).toBeNull()
  })

  it('before, during and after the leave', () => {
    expect(homeLeaveSummary(plan(), '2027-01-01')).toMatchObject({ phase: 'before', totalDays: 60, daysRemaining: 60, daysToJoining: 165, documentsCheckDate: '2027-06-15' })
    expect(homeLeaveSummary(plan(), '2027-04-02')).toMatchObject({ phase: 'on_leave', daysRemaining: 60 })
    expect(homeLeaveSummary(plan(), '2027-05-31')).toMatchObject({ phase: 'on_leave', daysRemaining: 1 })
    expect(homeLeaveSummary(plan(), '2027-06-01')).toMatchObject({ phase: 'after', daysRemaining: 0 })
    expect(homeLeaveSummary(plan(), '2027-06-16').daysToJoining).toBe(-1)
  })

  it('without a joining date, documents must last until the day after the leave', () => {
    expect(homeLeaveSummary(plan({ targetJoiningDate: null }), '2027-01-01')).toMatchObject({ daysToJoining: null, documentsCheckDate: '2027-06-01' })
    expect(homeLeaveSummary({ leaveStartDate: null, plannedLeaveDays: null, leaveEndDate: null, targetJoiningDate: null }, '2027-01-01')).toEqual({
      phase: null,
      leaveStart: null,
      leaveEnd: null,
      totalDays: null,
      daysRemaining: null,
      daysToJoining: null,
      documentsCheckDate: null,
    })
  })
})
