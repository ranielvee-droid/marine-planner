import { describe, expect, it } from 'vitest'

import { daysFromEnd, effectivePlan, endFromDays, leavePlanFor, leaveSummary, yearsMonthsDays } from '../contract'
import type { HomeLeavePlan } from '@/domain/types'

const plan = (over: Partial<HomeLeavePlan>): HomeLeavePlan => ({
  id: 'p',
  personId: 'x',
  assignmentId: null,
  leaveStartDate: null,
  plannedLeaveDays: null,
  leaveEndDate: null,
  targetJoiningDate: null,
  notes: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...over,
})

describe('home-leave maths', () => {
  it('turns planned days into an inclusive end date and back', () => {
    expect(endFromDays('2027-04-01', 60)).toBe('2027-05-30')
    expect(endFromDays('2027-04-01', 1)).toBe('2027-04-01')
    expect(endFromDays('2027-04-01', 0)).toBeNull()
    expect(endFromDays(null, 10)).toBeNull()
    expect(daysFromEnd('2027-04-01', '2027-05-30')).toBe(60)
    expect(daysFromEnd('2027-04-01', '2027-04-01')).toBe(1)
    expect(daysFromEnd('2027-04-02', '2027-04-01')).toBeNull()
  })

  it('defaults the leave start to the planned sign-off', () => {
    expect(effectivePlan(null, '2027-04-01')).toMatchObject({ leaveStartDate: '2027-04-01', startIsDefault: true })
    expect(effectivePlan(plan({ leaveStartDate: '2027-04-05' }), '2027-04-01')).toMatchObject({ leaveStartDate: '2027-04-05', startIsDefault: false })
    expect(effectivePlan(null, null)).toMatchObject({ leaveStartDate: null, startIsDefault: false })
  })

  it('counts leave days remaining before, during and after the leave', () => {
    const p = plan({ leaveStartDate: '2027-04-01', plannedLeaveDays: 60, targetJoiningDate: '2027-06-15' })
    expect(leaveSummary(p, null, '2027-03-01')).toMatchObject({ phase: 'before', daysRemaining: 60, totalDays: 60, daysToJoining: 106, documentsCheckDate: '2027-06-15' })
    expect(leaveSummary(p, null, '2027-04-01')).toMatchObject({ phase: 'on_leave', daysRemaining: 60 })
    expect(leaveSummary(p, null, '2027-05-30')).toMatchObject({ phase: 'on_leave', daysRemaining: 1 })
    expect(leaveSummary(p, null, '2027-05-31')).toMatchObject({ phase: 'after', daysRemaining: 0 })
    // Without a joining date, documents are checked for the day after the leave.
    expect(leaveSummary(plan({ leaveStartDate: '2027-04-01', plannedLeaveDays: 60 }), null, '2027-03-01').documentsCheckDate).toBe('2027-05-31')
  })

  it('an explicit end date wins over the planned days', () => {
    expect(leaveSummary(plan({ leaveStartDate: '2027-04-01', plannedLeaveDays: 60, leaveEndDate: '2027-04-10' }), null, '2027-03-01').totalDays).toBe(10)
  })

  it('picks the plan of the current contract, else the newest', () => {
    const a = plan({ id: 'a', assignmentId: 'c1' })
    const b = plan({ id: 'b', assignmentId: null })
    expect(leavePlanFor([b, a], 'c1')?.id).toBe('a')
    expect(leavePlanFor([b, a], 'c2')?.id).toBe('b')
    expect(leavePlanFor([], 'c1')).toBeNull()
  })
})

describe('years, months and days', () => {
  it('splits days with 30.4375-day months', () => {
    expect(yearsMonthsDays(0)).toEqual({ years: 0, months: 0, days: 0 })
    expect(yearsMonthsDays(30)).toEqual({ years: 0, months: 0, days: 30 })
    expect(yearsMonthsDays(366)).toEqual({ years: 1, months: 0, days: 1 })
    expect(yearsMonthsDays(400)).toEqual({ years: 1, months: 1, days: 4 })
  })
})
