import { describe, expect, it } from 'vitest'

import type { Certificate } from '@/domain/types'

import { validateDraft } from '../draft'
import {
  DEFAULT_FILTERS,
  applyFilters,
  categoryCounts,
  explainStatus,
  filtersFromSearch,
  filtersToSearch,
  groupByCategory,
  healthTotals,
  listSections,
  maskNumber,
  presetTypeLabel,
  sheetFilterCount,
  statusChip,
  statusCounts,
  toEntry,
} from '../model'
import { checkDate, defaultBasis, resolveBasis } from '../nextContract'

const TODAY = '2026-12-12'
const ALERTS = { monthsBefore: [6, 3, 1], onDay: true }

let n = 0
function cert(overrides: Partial<Certificate>): Certificate {
  n += 1
  return {
    id: `c${n}`,
    personId: 'p1',
    typeKey: 'bt',
    customType: null,
    category: 'stcw',
    number: `NUM-${n}`,
    title: null,
    issuingAuthority: null,
    placeOfIssue: null,
    trainingCentre: null,
    courseStartDate: null,
    courseEndDate: null,
    issueDate: '2024-01-01',
    expiryDate: '2029-01-01',
    noExpiry: false,
    revalidationDate: null,
    grade: null,
    workflow: 'none',
    originalLocation: 'with_me',
    originalLocationNote: null,
    supersededById: null,
    notes: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

const labels: Record<string, string> = {
  'certificates:types.passport': 'Passport',
  'certificates:types.bt': 'Basic training (BT)',
  'certificates:types.medical': 'Medical certificate (PEME)',
  'certificates:types.coc': 'Certificate of competency (COC)',
}
const tl = (key: string): string => labels[key] ?? key
const entry = (c: Certificate) => toEntry(c, TODAY, ALERTS, tl)

const passport = cert({ typeKey: 'passport', category: 'identity', number: 'P0000000A', issuingAuthority: 'Example Foreign Affairs Office', expiryDate: '2027-08-12' })
const medical = cert({ typeKey: 'medical', category: 'medical', expiryDate: '2027-01-01', notes: 'Clinic near the port' })
const expiredBt = cert({ typeKey: 'bt', expiryDate: '2026-11-30', workflow: 'in_renewal' })
const yellow = cert({ typeKey: null, customType: 'Yellow card', category: 'medical', expiryDate: null, noExpiry: true })
const coc = cert({ typeKey: 'coc', category: 'competency', expiryDate: '2029-08-01', workflow: 'submitted_to_agency' })
const all = [passport, medical, expiredBt, yellow, coc].map(entry)

describe('register filtering, search and order', () => {
  it('sorts most urgent first: expired, expiring soon, then valid, then no expiry', () => {
    expect(applyFilters(all, DEFAULT_FILTERS).map((e) => e.label)).toEqual(['Basic training (BT)', 'Medical certificate (PEME)', 'Passport', 'Certificate of competency (COC)', 'Yellow card'])
  })

  it('sorts by expiry date as an option, "No expiry" last', () => {
    expect(applyFilters(all, { ...DEFAULT_FILTERS, sort: 'expiry' }).map((e) => e.cert.id)).toEqual([expiredBt.id, medical.id, passport.id, coc.id, yellow.id])
  })

  it('searches type label, custom title, number, authority and notes; every word must match', () => {
    const q = (query: string) => applyFilters(all, { ...DEFAULT_FILTERS, query }).map((e) => e.cert.id)
    expect(q('passport')).toEqual([passport.id])
    expect(q('p0000000a')).toEqual([passport.id])
    expect(q('foreign affairs')).toEqual([passport.id])
    expect(q('clinic port')).toEqual([medical.id])
    expect(q('yellow')).toEqual([yellow.id])
    expect(q('passport clinic')).toEqual([])
  })

  it('filters by status (several at once, workflow flags included) and by category', () => {
    const f = (statuses: Parameters<typeof applyFilters>[1]['statuses'], category: Parameters<typeof applyFilters>[1]['category'] = 'all') =>
      applyFilters(all, { ...DEFAULT_FILTERS, statuses, category }).map((e) => e.cert.id)
    expect(f(['expired'])).toEqual([expiredBt.id])
    expect(f(['expiring_soon'])).toEqual([medical.id])
    expect(f(['expired', 'expiring_soon'])).toEqual([expiredBt.id, medical.id])
    expect(f(['in_renewal'])).toEqual([expiredBt.id])
    expect(f(['submitted_to_agency'])).toEqual([coc.id])
    expect(f(['no_expiry'])).toEqual([yellow.id])
    expect(f([], 'medical')).toEqual([medical.id, yellow.id])
  })

  it('counts each status over what the search and category let through', () => {
    const counts = statusCounts(all, DEFAULT_FILTERS)
    expect(counts).toMatchObject({ expired: 1, expiring_soon: 1, valid: 2, no_expiry: 1, in_renewal: 1, submitted_to_agency: 1, no_date: 0 })
    expect(statusCounts(all, { query: '', category: 'medical' })).toMatchObject({ expiring_soon: 1, no_expiry: 1, valid: 0 })
    expect(categoryCounts(all, { query: '', statuses: [] })).toMatchObject({ all: 5, identity: 1, medical: 2, stcw: 1, competency: 1, company: 0 })
  })

  it('groups by category in the fixed order and keeps the order inside each group', () => {
    const groups = groupByCategory(applyFilters(all, DEFAULT_FILTERS))
    expect(groups.map((g) => g.category)).toEqual(['identity', 'competency', 'stcw', 'medical'])
    expect(groups[3]?.entries.map((e) => e.cert.id)).toEqual([medical.id, yellow.id])
  })

  it('keeps the filters in the query string and leaves other parameters alone', () => {
    const filters = { query: 'pass', statuses: ['expired', 'expiring_soon'] as const, category: 'identity' as const, sort: 'expiry' as const }
    const params = filtersToSearch({ ...filters, statuses: [...filters.statuses] }, new URLSearchParams('seed=demo'))
    expect(params.get('seed')).toBe('demo')
    expect(filtersFromSearch(params)).toEqual({ ...filters, statuses: ['expired', 'expiring_soon'] })
    expect(filtersFromSearch(new URLSearchParams('status=bogus,valid&category=nope'))).toEqual({ ...DEFAULT_FILTERS, statuses: ['valid'] })
    expect(filtersToSearch(DEFAULT_FILTERS, new URLSearchParams('q=x&status=valid')).toString()).toBe('')
  })

  it('totals for the summary card', () => {
    expect(healthTotals(all)).toEqual({ expired: 1, expiring: 1, valid: 3, noDate: 0 })
  })
})

describe('list sections', () => {
  it('Most urgent: "Needs attention" (expired, expiring soon, failing the next-contract check) first, then the rest by category', () => {
    const sorted = applyFilters(all, DEFAULT_FILTERS)
    const sections = listSections(sorted, 'urgent', new Set([passport.id]))
    expect(sections.map((s) => s.key)).toEqual(['attention', 'competency', 'medical'])
    expect(sections[0]?.entries.map((e) => e.label)).toEqual(['Basic training (BT)', 'Medical certificate (PEME)', 'Passport'])
    expect(sections[2]?.entries.map((e) => e.label)).toEqual(['Yellow card'])
  })

  it('without anything needing attention there is no such section', () => {
    const fine = [passport, coc].map(entry)
    expect(listSections(applyFilters(fine, DEFAULT_FILTERS), 'urgent').map((s) => s.key)).toEqual(['identity', 'competency'])
  })

  it('Expiry date: one flat list by date', () => {
    const sorted = applyFilters(all, { ...DEFAULT_FILTERS, sort: 'expiry' })
    const sections = listSections(sorted, 'expiry', new Set([passport.id]))
    expect(sections).toHaveLength(1)
    expect(sections[0]?.key).toBe('all')
    expect(sections[0]?.entries.map((e) => e.label)).toEqual(['Basic training (BT)', 'Medical certificate (PEME)', 'Passport', 'Certificate of competency (COC)', 'Yellow card'])
  })

  it('counts the Filter sheet choices that differ from the default', () => {
    expect(sheetFilterCount(DEFAULT_FILTERS)).toBe(0)
    expect(sheetFilterCount({ ...DEFAULT_FILTERS, statuses: ['expired'] })).toBe(0)
    expect(sheetFilterCount({ ...DEFAULT_FILTERS, statuses: ['expired', 'in_renewal'], category: 'stcw', sort: 'expiry' })).toBe(3)
  })

  it('shared file names use the preset label, never the officer\'s own text', () => {
    const t = (key: string): string => ({ 'certificates:types.passport': 'Passport', 'certificates:types.custom': 'Custom document' })[key] ?? key
    expect(presetTypeLabel({ typeKey: 'passport', customType: null }, t)).toBe('Passport')
    expect(presetTypeLabel({ typeKey: 'passport', customType: 'My old passport' }, t)).toBe('Passport')
    expect(presetTypeLabel({ typeKey: null, customType: 'Panama endorsement' }, t)).toBe('Custom document')
  })
})

describe('display', () => {
  it('masks the number to its last 4 characters', () => {
    expect(maskNumber('P0000000A')).toBe('•••• 000A')
  })

  it('a missing expiry date is its own neutral "No date" placard, never "Valid"', () => {
    const e = entry(cert({ expiryDate: null }))
    expect(statusChip(e.status, (k) => k)).toEqual({ kind: 'neutral', label: 'certificates:statusWord.missing' })
  })

  it('explains the status with the alert window or the 6-month rule', () => {
    const calls: Array<[string, Record<string, unknown> | undefined]> = []
    const t = (key: string, options?: Record<string, unknown>) => {
      calls.push([key, options])
      return key
    }
    const fmt = (ymd: string) => ymd
    explainStatus(entry(cert({ expiryDate: '2027-01-23' })), t, fmt)
    expect(calls).toContainEqual(['certificates:explain.window', { count: 42, months: 3 }])
    calls.length = 0
    // With 3- and 1-month alerts only, a passport is still flagged from 6 months by the rule.
    explainStatus(toEntry(cert({ typeKey: 'passport', category: 'identity', expiryDate: '2027-05-01' }), TODAY, { monthsBefore: [3, 1], onDay: true }, tl), t, fmt)
    expect(calls).toContainEqual(['certificates:explain.sixMonth', { label: 'Passport' }])
    calls.length = 0
    explainStatus(expiredBtEntry(), t, fmt)
    expect(calls).toContainEqual(['certificates:explain.expired', { count: 12, date: '2026-11-30' }])
  })
})

function expiredBtEntry() {
  return entry(expiredBt)
}

describe('create step validation', () => {
  it('asks for a type, a number, a date of issue and an expiry date (or No expiry)', () => {
    expect(validateDraft({ typeKey: null, customType: null, number: ' ', issueDate: null, expiryDate: null, noExpiry: false })).toEqual({
      type: 'create.typeRequired',
      number: 'fields.numberRequired',
      issueDate: 'fields.issueRequired',
      expiryDate: 'fields.expiryRequired',
    })
    expect(validateDraft({ typeKey: 'passport', customType: null, number: 'P0000000A', issueDate: '2026-01-01', expiryDate: null, noExpiry: true })).toEqual({})
    expect(validateDraft({ typeKey: null, customType: 'Own type', number: 'X1', issueDate: '2026-01-01', expiryDate: '2025-01-01', noExpiry: false })).toEqual({
      expiryDate: 'fields.expiryBeforeIssue',
    })
  })
})

describe('next-contract basis', () => {
  it('uses the planned sign-off on board, the next joining at home, and honours a switch', () => {
    const dates = { signOff: '2027-04-29', joining: '2027-07-13', onBoard: true }
    expect(defaultBasis(dates)).toBe('signoff')
    expect(defaultBasis({ ...dates, onBoard: false })).toBe('joining')
    expect(resolveBasis('joining', dates)).toBe('joining')
    expect(resolveBasis('joining', { ...dates, joining: null })).toBe('signoff')
    expect(checkDate(resolveBasis(null, { signOff: null, joining: null, onBoard: false }), dates)).toBeNull()
  })
})
