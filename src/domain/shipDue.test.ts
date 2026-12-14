import { describe, expect, it } from 'vitest'
import { todayYmd } from '@/lib/dates'
import {
  type DueInput,
  attentionWindows,
  checklistDue,
  dueAlertDates,
  dueStatus,
  expiringWithin,
  itemStatus,
  markDone,
  nextChecklistDate,
  nextDueDate,
  quantityByType,
  shipCertificateAlertDates,
  shipCertificateStatus,
  surveyWindows,
  validityYears,
} from './shipDue'
import type { ChecklistTemplate, LsaDue, LsaItem, ShipCertificate } from './types'

const ALERTS = { monthsBefore: [6, 3, 1], onDay: true }
const TODAY = '2026-12-13'

const interval = (over: Partial<DueInput> = {}): DueInput => ({ kind: 'service', mode: 'interval', intervalMonths: 12, lastDoneDate: '2025-12-13', expiryDate: null, overrideNextDue: null, ...over })
const fixed = (over: Partial<DueInput> = {}): DueInput => ({ kind: 'expiry', mode: 'expiry', intervalMonths: null, lastDoneDate: null, expiryDate: '2026-12-13', overrideNextDue: null, ...over })

function due(id: string, over: Partial<LsaDue> = {}): LsaDue {
  return { id, shipId: 's', itemId: 'i', customLabel: null, position: 0, notes: null, createdAt: 't', updatedAt: 't', ...interval(), ...over } as LsaDue
}

function item(over: Partial<LsaItem> = {}): LsaItem {
  return {
    id: 'i',
    shipId: 's',
    category: 'lsa',
    typeKey: 'liferaft',
    customType: null,
    location: 'Boat deck',
    quantity: 1,
    serialNumber: null,
    makeModel: null,
    manufactureDate: null,
    statusOverride: 'none',
    notes: null,
    createdAt: 't',
    updatedAt: 't',
    ...over,
  }
}

function cert(over: Partial<ShipCertificate> = {}): ShipCertificate {
  return {
    id: 'c',
    shipId: 's',
    typeKey: 'safety_equipment',
    customName: null,
    number: 'X',
    issuingAuthority: null,
    issueDate: '2024-06-15',
    expiryDate: '2029-06-14',
    noExpiry: false,
    surveyMode: 'annual_intermediate',
    intermediateYear: 2,
    windowOverrides: {},
    notes: null,
    createdAt: 't',
    updatedAt: 't',
    ...over,
  }
}

describe('nextDueDate', () => {
  it('interval mode: last done + interval months; expiry mode: the fixed date; the override wins', () => {
    expect(nextDueDate(interval())).toEqual({ date: '2026-12-13', source: 'interval', invalid: false })
    expect(nextDueDate(fixed({ expiryDate: '2027-03-01' }))).toEqual({ date: '2027-03-01', source: 'expiry', invalid: false })
    expect(nextDueDate(interval({ overrideNextDue: '2027-01-05' }))).toEqual({ date: '2027-01-05', source: 'override', invalid: false })
    expect(nextDueDate(fixed({ overrideNextDue: '2027-01-05' })).source).toBe('override')
  })

  it('expiry and interval modes ignore each other’s fields', () => {
    expect(nextDueDate(interval({ expiryDate: '2020-01-01' })).date).toBe('2026-12-13')
    expect(nextDueDate(fixed({ lastDoneDate: '2020-01-01', intervalMonths: 1 })).date).toBe('2026-12-13')
  })

  it('31 Jan + 1 month is the end of February (28, or 29 in a leap year)', () => {
    expect(nextDueDate(interval({ lastDoneDate: '2027-01-31', intervalMonths: 1 })).date).toBe('2027-02-28')
    expect(nextDueDate(interval({ lastDoneDate: '2028-01-31', intervalMonths: 1 })).date).toBe('2028-02-29')
    expect(nextDueDate(interval({ lastDoneDate: '2026-08-31', intervalMonths: 30 })).date).toBe('2029-02-28')
  })

  it('29 Feb + 12 months is 28 Feb; + 48 months is 29 Feb again', () => {
    expect(nextDueDate(interval({ lastDoneDate: '2028-02-29', intervalMonths: 12 })).date).toBe('2029-02-28')
    expect(nextDueDate(interval({ lastDoneDate: '2028-02-29', intervalMonths: 48 })).date).toBe('2032-02-29')
  })

  it('missing pieces give no date; broken dates are flagged', () => {
    expect(nextDueDate(interval({ lastDoneDate: null }))).toEqual({ date: null, source: null, invalid: false })
    expect(nextDueDate(interval({ intervalMonths: null })).date).toBeNull()
    expect(nextDueDate(interval({ intervalMonths: 0 })).date).toBeNull()
    expect(nextDueDate(fixed({ expiryDate: '' })).invalid).toBe(false)
    expect(nextDueDate(fixed({ expiryDate: '2026-02-30' })).invalid).toBe(true)
    expect(nextDueDate(interval({ lastDoneDate: 'yesterday' })).invalid).toBe(true)
    expect(nextDueDate(interval({ overrideNextDue: '13/12/2026' })).invalid).toBe(true)
  })
})

describe('dueStatus', () => {
  it('due today, yesterday and tomorrow (services read "overdue")', () => {
    expect(dueStatus(interval(), '2026-12-12', ALERTS)).toMatchObject({ status: 'due_soon', reason: 'alert_window', daysLeft: 1, kind: 'due', windowMonths: 1 })
    expect(dueStatus(interval(), TODAY, ALERTS)).toMatchObject({ status: 'due_soon', reason: 'due_today', daysLeft: 0, kind: 'due' })
    expect(dueStatus(interval(), '2026-12-14', ALERTS)).toMatchObject({ status: 'overdue', reason: 'overdue', daysLeft: -1, kind: 'overdue', expires: false })
  })

  it('pyrotechnics, HRUs and batteries read "expired" once past; tests read "overdue"', () => {
    expect(dueStatus(fixed(), '2026-12-14', ALERTS)).toMatchObject({ status: 'expired', reason: 'expired', expires: true })
    expect(dueStatus(fixed({ kind: 'battery_expiry' }), '2026-12-14', ALERTS).status).toBe('expired')
    expect(dueStatus(interval({ kind: 'hru_expiry', intervalMonths: 24, lastDoneDate: '2024-12-13' }), '2026-12-14', ALERTS).status).toBe('expired')
    expect(dueStatus(fixed({ kind: 'hydrostatic_test' }), '2026-12-14', ALERTS).status).toBe('overdue')
    expect(dueStatus(interval({ kind: 'release_gear_test' }), '2026-12-14', ALERTS).status).toBe('overdue')
  })

  it('alert-window edges: due soon from the first day of the widest window', () => {
    const d = fixed({ expiryDate: '2027-06-13' })
    expect(dueStatus(d, '2026-12-12', ALERTS)).toMatchObject({ status: 'ok', windowMonths: null, nextAlertDate: '2026-12-13' })
    expect(dueStatus(d, TODAY, ALERTS)).toMatchObject({ status: 'due_soon', windowMonths: 6, nextAlertDate: TODAY })
    expect(dueStatus(d, '2027-03-13', ALERTS)).toMatchObject({ windowMonths: 3 })
    expect(dueStatus(d, '2027-05-13', ALERTS)).toMatchObject({ windowMonths: 1, nextAlertDate: '2027-05-13' })
    // A window that starts on a month end that does not exist: 31 Aug − 6 months = 28 Feb.
    expect(dueStatus(fixed({ expiryDate: '2027-08-31' }), '2027-02-27', ALERTS).status).toBe('ok')
    expect(dueStatus(fixed({ expiryDate: '2027-08-31' }), '2027-02-28', ALERTS).status).toBe('due_soon')
  })

  it('no windows at all: only the day itself is due soon', () => {
    const none = { monthsBefore: [], onDay: false }
    expect(dueStatus(interval(), '2026-12-12', none).status).toBe('ok')
    expect(dueStatus(interval(), TODAY, none).status).toBe('due_soon')
  })

  it('an override replaces the computed date until "Mark done"', () => {
    const d = interval({ overrideNextDue: '2027-09-01' })
    expect(dueStatus(d, '2026-12-14', ALERTS)).toMatchObject({ status: 'ok', nextDue: '2027-09-01', source: 'override' })
    expect(dueStatus(interval({ overrideNextDue: '2026-12-01' }), TODAY, ALERTS)).toMatchObject({ status: 'overdue', daysLeft: -12 })
  })

  it('no date and broken dates are neutral, never a crash', () => {
    expect(dueStatus(interval({ lastDoneDate: null }), TODAY, ALERTS)).toMatchObject({ status: 'no_date', reason: 'no_date', kind: 'neutral', daysLeft: null })
    expect(dueStatus(fixed({ expiryDate: '2026-13-01' }), TODAY, ALERTS)).toMatchObject({ status: 'no_date', reason: 'invalid_date' })
    expect(dueStatus(interval(), 'not-a-day', ALERTS)).toMatchObject({ status: 'no_date', reason: 'invalid_date' })
  })

  it('alert dates: one per window and the day itself, oldest first; same rules as documents', () => {
    expect(dueAlertDates(fixed({ expiryDate: '2027-08-31' }), ALERTS)).toEqual([
      { date: '2027-02-28', months: 6, dueDate: '2027-08-31' },
      { date: '2027-05-31', months: 3, dueDate: '2027-08-31' },
      { date: '2027-07-31', months: 1, dueDate: '2027-08-31' },
      { date: '2027-08-31', months: null, dueDate: '2027-08-31' },
    ])
    expect(dueAlertDates(interval({ lastDoneDate: null }), ALERTS)).toEqual([])
    expect(dueAlertDates(fixed(), { monthsBefore: [1], onDay: false })).toHaveLength(1)
  })
})

describe('itemStatus', () => {
  it('the worst due wins: overdue beats due soon beats no date beats OK; ties go to the earliest date', () => {
    const dues = [
      due('ok', { kind: 'annual_test', lastDoneDate: '2026-10-01' }),
      due('soon', { kind: 'battery_expiry', mode: 'expiry', expiryDate: '2027-01-20' }),
      due('none', { kind: 'hru_expiry', lastDoneDate: null }),
    ]
    const s = itemStatus(item(), dues, TODAY, ALERTS)
    expect(s.status).toBe('due_soon')
    expect(s.worst?.due.id).toBe('soon')
    expect(s.dues.map((d) => d.due.id)).toEqual(['soon', 'none', 'ok'])
    expect(s.nextDue).toBe('2027-01-20')
    const withOverdue = itemStatus(item(), [...dues, due('late', { lastDoneDate: '2025-11-01' }), due('later', { lastDoneDate: '2025-10-01' })], TODAY, ALERTS)
    expect(withOverdue).toMatchObject({ status: 'overdue', kind: 'overdue' })
    expect(withOverdue.worst?.due.id).toBe('later')
  })

  it('an item with no dues reads "no date"; one with only OK dates reads OK', () => {
    expect(itemStatus(item(), [], TODAY, ALERTS)).toMatchObject({ status: 'no_date', kind: 'neutral', worst: null, nextDue: null })
    expect(itemStatus(item(), [due('a', { lastDoneDate: '2026-11-01' })], TODAY, ALERTS).status).toBe('ok')
  })

  it('an out-of-service item keeps its computed status and carries a neutral flag', () => {
    const s = itemStatus(item({ statusOverride: 'out_of_service' }), [due('late', { lastDoneDate: '2025-01-01' })], TODAY, ALERTS)
    expect(s).toMatchObject({ status: 'overdue', override: 'out_of_service', flag: 'out_of_service' })
    expect(itemStatus(item({ statusOverride: 'landed_for_service' }), [], TODAY, ALERTS).flag).toBe('landed_for_service')
    expect(itemStatus(item(), [], TODAY, ALERTS).flag).toBeNull()
  })
})

describe('markDone', () => {
  it('interval mode moves last done to the date and clears the override', () => {
    const r = markDone(interval({ overrideNextDue: '2027-01-01' }), '2026-12-10')
    expect(r.patch).toEqual({ lastDoneDate: '2026-12-10', overrideNextDue: null })
    expect(r.log).toEqual({ kind: 'service', doneDate: '2026-12-10', dueDateBefore: '2027-01-01', nextDueAfter: '2027-12-10' })
  })

  it('expiry mode needs the new expiry date, after the date done', () => {
    expect(() => markDone(fixed(), '2026-12-10')).toThrow(/newExpiryDate/)
    expect(() => markDone(fixed(), '2026-12-10', { newExpiryDate: '2026-12-10' })).toThrow(/after the date done/)
    const r = markDone(fixed(), '2026-12-10', { newExpiryDate: '2029-12-01' })
    expect(r.patch).toEqual({ expiryDate: '2029-12-01', overrideNextDue: null })
    expect(r.log).toMatchObject({ dueDateBefore: '2026-12-13', nextDueAfter: '2029-12-01' })
  })

  it('refuses invalid and future dates', () => {
    expect(() => markDone(interval(), '2026-02-30')).toThrow(/calendar date/)
    expect(() => markDone(interval(), '2026-12-14', { today: TODAY })).toThrow(/after today/)
    expect(markDone(interval(), TODAY, { today: TODAY }).patch.lastDoneDate).toBe(TODAY)
  })

  it('31 Jan done monthly is next due at the end of February', () => {
    expect(markDone(interval({ intervalMonths: 1 }), '2028-01-31').log.nextDueAfter).toBe('2028-02-29')
  })
})

describe('ship certificates', () => {
  it('status follows the document rules without the 6-month rule', () => {
    expect(shipCertificateStatus({ expiryDate: '2027-01-12', noExpiry: false }, TODAY, ALERTS)).toMatchObject({ status: 'expiring_soon', daysLeft: 30 })
    expect(shipCertificateStatus({ expiryDate: '2026-12-12', noExpiry: false }, TODAY, ALERTS).status).toBe('expired')
    expect(shipCertificateStatus({ expiryDate: '2026-12-13', noExpiry: false }, TODAY, ALERTS)).toMatchObject({ status: 'expiring_soon', reason: 'due_today' })
    expect(shipCertificateStatus({ expiryDate: '2027-06-14', noExpiry: false }, TODAY, ALERTS).status).toBe('valid')
    expect(shipCertificateStatus({ expiryDate: null, noExpiry: true }, TODAY, ALERTS).status).toBe('no_expiry')
    expect(shipCertificateAlertDates({ expiryDate: null, noExpiry: true }, ALERTS)).toEqual([])
    expect(shipCertificateAlertDates({ expiryDate: '2027-06-14', noExpiry: false }, ALERTS).map((a) => a.date)).toEqual(['2026-12-14', '2027-03-14', '2027-05-14', '2027-06-14'])
  })
})

describe('surveyWindows', () => {
  it('a 5-year certificate has windows at years 1–4, anniversary ±3 months, intermediate at year 2', () => {
    const windows = surveyWindows(cert(), TODAY)
    expect(windows.map((w) => [w.index, w.anniversary, w.opens, w.closes, w.intermediate, w.status])).toEqual([
      [1, '2025-06-14', '2025-03-14', '2025-09-14', false, 'missed'],
      [2, '2026-06-14', '2026-03-14', '2026-09-14', true, 'missed'],
      [3, '2027-06-14', '2027-03-14', '2027-09-14', false, 'upcoming'],
      [4, '2028-06-14', '2028-03-14', '2028-09-14', false, 'upcoming'],
    ])
    expect(surveyWindows(cert({ intermediateYear: 3 }), TODAY).map((w) => w.intermediate)).toEqual([false, false, true, false])
    expect(surveyWindows(cert({ surveyMode: 'annual' }), TODAY).some((w) => w.intermediate)).toBe(false)
  })

  it('window edges: opens and closes are inside the window', () => {
    const w3 = (today: string) => surveyWindows(cert(), today)[2]
    expect(w3('2027-03-13')).toMatchObject({ status: 'upcoming', daysToOpen: 1 })
    expect(w3('2027-03-14')).toMatchObject({ status: 'open', daysToOpen: 0, daysToClose: 184 })
    expect(w3('2027-09-14')).toMatchObject({ status: 'open', daysToClose: 0 })
    expect(w3('2027-09-15')).toMatchObject({ status: 'missed', daysToClose: -1 })
  })

  it('month ends and leap days are clamped', () => {
    const mayEnd = surveyWindows(cert({ issueDate: '2024-06-01', expiryDate: '2029-05-31' }), TODAY)[2]
    expect(mayEnd).toMatchObject({ anniversary: '2027-05-31', opens: '2027-02-28', closes: '2027-08-31' })
    const novEnd = surveyWindows(cert({ issueDate: '2024-12-01', expiryDate: '2029-11-30' }), TODAY)[2]
    expect(novEnd).toMatchObject({ anniversary: '2027-11-30', opens: '2027-08-30', closes: '2028-02-29' })
    const leap = surveyWindows(cert({ issueDate: '2023-03-01', expiryDate: '2028-02-29' }), TODAY)
    expect(leap.map((w) => w.anniversary)).toEqual(['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28'])
    expect(leap[0]).toMatchObject({ opens: '2023-11-29', closes: '2024-05-29' })
  })

  it('overrides replace the anniversary or an edge, and "done" closes the window', () => {
    const windows = surveyWindows(cert({ windowOverrides: { '2': { doneDate: '2026-05-01' }, '3': { anniversary: '2027-07-01' }, '4': { opens: '2028-01-01', closes: '2028-12-31' } } }), TODAY)
    expect(windows[1]).toMatchObject({ status: 'done', doneDate: '2026-05-01', overridden: true })
    expect(windows[2]).toMatchObject({ anniversary: '2027-07-01', opens: '2027-04-01', closes: '2027-10-01', overridden: true })
    expect(windows[3]).toMatchObject({ anniversary: '2028-06-14', opens: '2028-01-01', closes: '2028-12-31' })
    expect(windows[0]?.overridden).toBe(false)
    // Damaged override values are ignored.
    expect(surveyWindows(cert({ windowOverrides: { '3': { anniversary: 'soon' } as never } }), TODAY)[2]?.anniversary).toBe('2027-06-14')
  })

  it('validity: issue → expiry rounded to whole years; 5 without an issue date; none without expiry', () => {
    expect(validityYears(cert())).toBe(5)
    expect(validityYears(cert({ issueDate: null }))).toBe(5)
    expect(validityYears(cert({ issueDate: '2026-01-01', expiryDate: '2028-12-31' }))).toBe(3)
    expect(validityYears(cert({ noExpiry: true, expiryDate: null }))).toBeNull()
    expect(surveyWindows(cert({ issueDate: '2026-01-01', expiryDate: '2026-12-31' }), TODAY)).toEqual([])
    expect(surveyWindows(cert({ surveyMode: 'none' }), TODAY)).toEqual([])
    expect(surveyWindows(cert({ noExpiry: true, expiryDate: null }), TODAY)).toEqual([])
  })

  it('attention: open windows, the next upcoming one, and the latest missed one unless a later one was done', () => {
    expect(attentionWindows(surveyWindows(cert(), TODAY)).map((w) => [w.index, w.status])).toEqual([
      [2, 'missed'],
      [3, 'upcoming'],
    ])
    const done2 = surveyWindows(cert({ windowOverrides: { '2': { doneDate: '2026-06-01' } } }), TODAY)
    expect(attentionWindows(done2).map((w) => w.index)).toEqual([3])
    const open = surveyWindows(cert(), '2027-04-01')
    expect(attentionWindows(open).map((w) => [w.index, w.status])).toEqual([
      [2, 'missed'],
      [3, 'open'],
      [4, 'upcoming'],
    ])
  })
})

describe('checklistDue', () => {
  const weekly = { frequency: 'weekly' } as const
  const monthly = { frequency: 'monthly' } as const

  it('weekly is 7 days after the last record: due today, yesterday, tomorrow', () => {
    const last = { performedDate: '2026-12-06' }
    expect(checklistDue(weekly, last, '2026-12-11')).toMatchObject({ status: 'ok', nextDue: TODAY, daysLeft: 2 })
    expect(checklistDue(weekly, last, '2026-12-12')).toMatchObject({ status: 'due_soon', daysLeft: 1, kind: 'due' })
    expect(checklistDue(weekly, last, TODAY)).toMatchObject({ status: 'due_soon', daysLeft: 0 })
    expect(checklistDue(weekly, last, '2026-12-14')).toMatchObject({ status: 'overdue', daysLeft: -1, kind: 'overdue' })
  })

  it('monthly is one calendar month: 31 Jan → 28 Feb, 29 Feb → 29 Mar', () => {
    expect(nextChecklistDate('monthly', '2027-01-31')).toBe('2027-02-28')
    expect(nextChecklistDate('monthly', '2028-02-29')).toBe('2028-03-29')
    expect(checklistDue(monthly, { performedDate: '2027-01-31' }, '2027-02-25')).toMatchObject({ status: 'due_soon', daysLeft: 3 })
    expect(checklistDue(monthly, { performedDate: '2027-01-31' }, '2027-02-24')).toMatchObject({ status: 'ok', daysLeft: 4 })
  })

  it('never done is due today', () => {
    expect(checklistDue(weekly, null, TODAY)).toEqual({ status: 'never_done', kind: 'due', nextDue: TODAY, daysLeft: 0, lastDate: null })
    expect(checklistDue(weekly, { performedDate: 'garbage' }, TODAY).status).toBe('never_done')
  })

  it('ship-time offsets: the same instant is a different ship date east and west', () => {
    const now = new Date('2026-12-13T20:00:00.000Z')
    const east = todayYmd(8 * 60, now)
    const west = todayYmd(-5 * 60, now)
    expect([east, west]).toEqual(['2026-12-14', '2026-12-13'])
    const last = { performedDate: '2026-12-06' }
    expect(checklistDue(weekly, last, east).status).toBe('overdue')
    expect(checklistDue(weekly, last, west).status).toBe('due_soon')
    expect(dueStatus(interval(), east, ALERTS).status).toBe('overdue')
    expect(dueStatus(interval(), west, ALERTS).status).toBe('due_soon')
  })
})

describe('expiringWithin', () => {
  const template = (id: string, frequency: 'weekly' | 'monthly'): ChecklistTemplate => ({ id, shipId: 's', kind: 'lsa', frequency, title: id, presetKey: null, position: 0, createdAt: 't', updatedAt: 't' })
  const input = {
    items: [
      { item: item({ id: 'raft' }), dues: [due('svc', { itemId: 'raft', lastDoneDate: '2026-01-01' }), due('hru', { itemId: 'raft', kind: 'hru_expiry', intervalMonths: 24, lastDoneDate: '2025-06-01' })] },
      { item: item({ id: 'flares', typeKey: 'hand_flare' }), dues: [due('exp', { itemId: 'flares', kind: 'expiry', mode: 'expiry', expiryDate: '2026-12-01' })] },
      { item: item({ id: 'off', statusOverride: 'out_of_service' }), dues: [due('offdue', { itemId: 'off', lastDoneDate: '2026-01-05' })] },
    ],
    certificates: [cert({ id: 'se' }), cert({ id: 'smc', typeKey: 'ism_smc', surveyMode: 'none', expiryDate: '2027-02-01' }), cert({ id: 'ton', noExpiry: true, expiryDate: null, surveyMode: 'none' })],
    checklists: [
      { template: template('weekly', 'weekly'), lastRecord: { performedDate: '2026-12-10' } },
      { template: template('monthly', 'monthly'), lastRecord: { performedDate: '2026-12-01' } },
    ],
  }

  it('collects everything due by today + N across the four sources, overdue first by date', () => {
    const rows = expiringWithin(input, TODAY, 30, ALERTS)
    expect(rows.map((r) => [r.key, r.date, r.status])).toEqual([
      ['equipment:flares:exp', '2026-12-01', 'expired'],
      ['equipment:raft:svc', '2027-01-01', 'due_soon'],
      ['equipment:off:offdue', '2027-01-05', 'due_soon'],
      ['checklist:monthly', '2027-01-01', 'ok'],
      ['survey:se:2', '2026-09-14', 'missed'],
      ['checklist:weekly', '2026-12-17', 'ok'],
    ].sort((a, b) => String(a[1]).localeCompare(String(b[1]))))
    expect(rows.find((r) => r.source === 'equipment' && r.refId === 'off')?.flag).toBe('out_of_service')
  })

  it('N = 60 adds the ship certificate; flagged items and overdue rows can be left out', () => {
    const rows = expiringWithin(input, TODAY, 60, ALERTS, { includeOverdue: false, includeFlagged: false })
    expect(rows.map((r) => r.key)).toEqual(['checklist:weekly', 'equipment:raft:svc', 'checklist:monthly', 'certificate:smc'])
    expect(expiringWithin(input, TODAY, 60, ALERTS, { sources: ['certificate'] }).map((r) => r.key)).toEqual(['certificate:smc'])
  })

  it('N = 0 keeps only what is due today or overdue; bad input gives nothing', () => {
    expect(expiringWithin(input, TODAY, 0, ALERTS).every((r) => r.daysLeft <= 0)).toBe(true)
    expect(expiringWithin(input, 'nope', 30, ALERTS)).toEqual([])
    expect(expiringWithin(input, TODAY, -1, ALERTS)).toEqual([])
  })
})

describe('quantityByType', () => {
  it('totals counted types across locations; custom labels group regardless of case', () => {
    const totals = quantityByType([
      item({ typeKey: 'lifejacket', location: 'Bridge', quantity: 4 }),
      item({ typeKey: 'lifejacket', location: 'Cabins', quantity: 24 }),
      item({ typeKey: 'lifejacket', location: 'Bridge', quantity: 2 }),
      item({ typeKey: null, customType: 'Spare  Lamp', location: 'Store', quantity: 3 }),
      item({ typeKey: null, customType: 'spare lamp', location: '', quantity: 1 }),
    ])
    expect(totals).toEqual([
      { typeKey: 'lifejacket', customType: null, category: 'lsa', total: 30, locations: ['Bridge', 'Cabins'], items: 3 },
      { typeKey: null, customType: 'Spare  Lamp', category: 'lsa', total: 4, locations: ['Store'], items: 2 },
    ])
  })
})

describe('ship "due soon" rule (lead decision 9)', () => {
  const RULE = { shortIntervalMonths: 1, longMonths: 3 }

  it('a 12-month service turns due soon 1 month before, not half a year before', () => {
    const service = interval({ kind: 'service', intervalMonths: 12, lastDoneDate: '2026-06-15' }) // next due 15 Jun 2027
    expect(dueStatus(service, '2026-12-15', RULE).status).toBe('ok')
    expect(dueStatus(service, '2027-05-14', RULE).status).toBe('ok')
    expect(dueStatus(service, '2027-05-15', RULE)).toMatchObject({ status: 'due_soon', reason: 'alert_window', windowMonths: 1 })
    expect(dueAlertDates(service, RULE).map((a) => [a.date, a.months])).toEqual([
      ['2027-05-15', 1],
      ['2027-06-15', null],
    ])
    // The personal document windows still apply when a caller passes them.
    expect(dueStatus(service, '2026-12-15', ALERTS)).toMatchObject({ status: 'due_soon', windowMonths: 6 })
  })

  it('a 30-month falls end-for-end interval uses the long window', () => {
    const falls = interval({ kind: 'end_for_end', intervalMonths: 30, lastDoneDate: '2024-09-15' }) // next due 15 Mar 2027
    expect(dueStatus(falls, '2026-12-14', RULE).status).toBe('ok')
    expect(dueStatus(falls, '2026-12-15', RULE)).toMatchObject({ status: 'due_soon', windowMonths: 3 })
    expect(dueAlertDates(falls, RULE).map((a) => a.date)).toEqual(['2026-12-15', '2027-03-15'])
  })

  it('a flare expiry (fixed date) uses the long window and reads Expired once past', () => {
    const flares = fixed({ kind: 'expiry', expiryDate: '2027-03-31' })
    expect(dueStatus(flares, '2026-12-30', RULE).status).toBe('ok')
    expect(dueStatus(flares, '2026-12-31', RULE)).toMatchObject({ status: 'due_soon', windowMonths: 3 })
    expect(dueStatus(flares, '2027-04-01', RULE).status).toBe('expired')
    expect(dueAlertDates(flares, RULE).map((a) => [a.date, a.months])).toEqual([
      ['2026-12-31', 3],
      ['2027-03-31', null],
    ])
  })

  it('a ship certificate uses the long window for status and alerts', () => {
    const smc = { expiryDate: '2027-04-10', noExpiry: false }
    expect(shipCertificateStatus(smc, '2027-01-09', RULE).status).toBe('valid')
    expect(shipCertificateStatus(smc, '2027-01-10', RULE)).toMatchObject({ status: 'expiring_soon', windowMonths: 3 })
    expect(shipCertificateAlertDates(smc, RULE).map((a) => a.date)).toEqual(['2027-01-10', '2027-04-10'])
    // A wider choice in Settings (6 months) moves both.
    expect(shipCertificateStatus(smc, '2026-10-10', { shortIntervalMonths: 1, longMonths: 6 }).status).toBe('expiring_soon')
  })

  it('the windows follow the setting and fall back to the defaults on bad values', () => {
    const service = interval({ intervalMonths: 6, lastDoneDate: '2026-09-15' }) // next due 15 Mar 2027
    expect(dueStatus(service, '2027-01-15', { shortIntervalMonths: 2, longMonths: 3 }).status).toBe('due_soon')
    expect(dueStatus(service, '2027-01-15', { shortIntervalMonths: 0, longMonths: 3 }).status).toBe('ok')
    expect(itemStatus(item(), [due('a', { intervalMonths: 12, lastDoneDate: '2026-01-20' })], '2026-12-20', RULE).status).toBe('due_soon')
    expect(itemStatus(item(), [due('a', { intervalMonths: 12, lastDoneDate: '2026-01-21' })], '2026-12-20', RULE).status).toBe('ok')
  })

  it('expiringWithin and the HRU (24 months) follow the rule too', () => {
    const hru = interval({ kind: 'hru_expiry', intervalMonths: 24, lastDoneDate: '2025-02-20' }) // 20 Feb 2027
    expect(dueStatus(hru, TODAY, RULE).status).toBe('due_soon')
    const entries = expiringWithin({ items: [{ item: item(), dues: [due('h', hru)] }], certificates: [], checklists: [] }, TODAY, 90, RULE)
    expect(entries.map((e) => [e.status, e.date])).toEqual([['due_soon', '2027-02-20']])
  })
})
