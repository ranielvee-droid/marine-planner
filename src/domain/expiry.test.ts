import { describe, expect, it } from 'vitest'
import {
  type AlertSettings,
  type ExpiryInput,
  alertDates,
  certificateDueDate,
  certificateStatus,
  certificateStatusRank,
  documentsForNextContract,
  statusKindOf,
  toKitHealth,
  toKitWorkflow,
} from './expiry'

const DEFAULT: AlertSettings = { monthsBefore: [6, 3, 1], onDay: true }

function cert(overrides: Partial<ExpiryInput> = {}): ExpiryInput {
  return { typeKey: 'coc', customType: null, category: 'competency', expiryDate: '2027-03-15', noExpiry: false, revalidationDate: null, supersededById: null, ...overrides }
}
const passport = (expiryDate: string, extra: Partial<ExpiryInput> = {}): ExpiryInput => cert({ typeKey: 'passport', category: 'identity', expiryDate, ...extra })

describe('certificateStatus: days around the expiry date', () => {
  it('the expiry day itself is "expiring soon" with 0 days left', () => {
    expect(certificateStatus(cert(), '2027-03-15', DEFAULT)).toMatchObject({
      status: 'expiring_soon',
      kind: 'due',
      reason: 'due_today',
      daysLeft: 0,
      windowMonths: 1,
      dueDate: '2027-03-15',
      dueKind: 'expiry',
      nextAlertDate: '2027-03-15',
    })
  })

  it('the day before is expiring soon (1 day left); the day after is expired (−1)', () => {
    expect(certificateStatus(cert(), '2027-03-14', DEFAULT)).toMatchObject({ status: 'expiring_soon', reason: 'alert_window', daysLeft: 1, windowMonths: 1 })
    expect(certificateStatus(cert(), '2027-03-16', DEFAULT)).toMatchObject({ status: 'expired', kind: 'overdue', reason: 'expired', daysLeft: -1, nextAlertDate: null })
    expect(certificateStatus(cert(), '2030-01-01', DEFAULT).status).toBe('expired')
  })

  it.each([
    // [today, status, windowMonths]
    ['2027-02-15', 'expiring_soon', 1], // first day of the 1-month window
    ['2027-02-14', 'expiring_soon', 3], // last day before it: still in the 3-month window
    ['2026-12-15', 'expiring_soon', 3], // first day of the 3-month window
    ['2026-12-14', 'expiring_soon', 6],
    ['2026-09-15', 'expiring_soon', 6], // first day of the 6-month window
    ['2026-09-14', 'valid', null], // the day before every window
    ['2025-01-01', 'valid', null],
  ] as const)('window edge %s → %s (%s)', (today, status, windowMonths) => {
    expect(certificateStatus(cert(), today, DEFAULT)).toMatchObject({ status, windowMonths })
  })

  it('next alert date moves along the alert dates and stops after the expiry day', () => {
    expect(certificateStatus(cert(), '2026-09-01', DEFAULT).nextAlertDate).toBe('2026-09-15')
    expect(certificateStatus(cert(), '2026-09-15', DEFAULT).nextAlertDate).toBe('2026-09-15')
    expect(certificateStatus(cert(), '2026-09-16', DEFAULT).nextAlertDate).toBe('2026-12-15')
    expect(certificateStatus(cert(), '2027-02-16', DEFAULT).nextAlertDate).toBe('2027-03-15')
    expect(certificateStatus(cert(), '2027-03-16', DEFAULT).nextAlertDate).toBeNull()
  })

  it('uses only the configured windows (a single 2-month window)', () => {
    const alerts = { monthsBefore: [2], onDay: true }
    expect(certificateStatus(cert(), '2027-01-15', alerts)).toMatchObject({ status: 'expiring_soon', windowMonths: 2 })
    expect(certificateStatus(cert(), '2027-01-14', alerts)).toMatchObject({ status: 'valid' })
  })

  it('with no windows and no on-day alert, only the expiry day is "expiring soon"', () => {
    const none = { monthsBefore: [], onDay: false }
    expect(certificateStatus(cert(), '2027-03-14', none).status).toBe('valid')
    expect(certificateStatus(cert(), '2027-03-15', none)).toMatchObject({ status: 'expiring_soon', reason: 'due_today', nextAlertDate: null })
    expect(certificateStatus(cert(), '2027-03-16', none).status).toBe('expired')
  })
})

describe('certificateStatus: month ends and leap days', () => {
  it('a 31 March expiry: windows clamp to month ends', () => {
    const c = cert({ expiryDate: '2027-03-31' })
    expect(alertDates(c, DEFAULT).map((a) => a.date)).toEqual(['2026-09-30', '2026-12-31', '2027-02-28', '2027-03-31'])
    expect(certificateStatus(c, '2027-02-28', DEFAULT)).toMatchObject({ windowMonths: 1, daysLeft: 31 })
    expect(certificateStatus(c, '2027-02-27', DEFAULT)).toMatchObject({ windowMonths: 3 })
  })

  it('a leap-day expiry (29 Feb 2028)', () => {
    const c = cert({ expiryDate: '2028-02-29' })
    expect(alertDates(c, DEFAULT).map((a) => a.date)).toEqual(['2027-08-29', '2027-11-29', '2028-01-29', '2028-02-29'])
    expect(certificateStatus(c, '2028-02-28', DEFAULT)).toMatchObject({ status: 'expiring_soon', daysLeft: 1 })
    expect(certificateStatus(c, '2028-02-29', DEFAULT)).toMatchObject({ status: 'expiring_soon', daysLeft: 0 })
    expect(certificateStatus(c, '2028-03-01', DEFAULT)).toMatchObject({ status: 'expired', daysLeft: -1 })
    expect(certificateStatus(c, '2027-08-28', DEFAULT).status).toBe('valid')
    expect(certificateStatus(c, '2027-08-29', DEFAULT).status).toBe('expiring_soon')
  })

  it('an expiry six months after a leap day lands its 6-month alert on 29 Feb', () => {
    expect(alertDates(cert({ expiryDate: '2028-08-29' }), DEFAULT)[0]?.date).toBe('2028-02-29')
    expect(alertDates(cert({ expiryDate: '2028-08-31' }), DEFAULT)[0]?.date).toBe('2028-02-29')
    expect(alertDates(cert({ expiryDate: '2027-08-31' }), DEFAULT)[0]?.date).toBe('2027-02-28')
  })

  it('counts days across a year end and a leap year exactly', () => {
    expect(certificateStatus(cert({ expiryDate: '2028-03-01' }), '2027-12-31', DEFAULT).daysLeft).toBe(61)
    expect(certificateStatus(cert({ expiryDate: '2027-03-01' }), '2026-12-31', DEFAULT).daysLeft).toBe(60)
  })
})

describe('6-month rule (passport and visas)', () => {
  const narrow = { monthsBefore: [3, 1], onDay: true }

  it('a passport is "expiring soon" from 6 months before, even when the windows are narrower', () => {
    expect(certificateStatus(passport('2027-06-30'), '2026-12-30', narrow)).toMatchObject({ status: 'expiring_soon', reason: 'six_month_rule', windowMonths: 6 })
    expect(certificateStatus(passport('2027-06-30'), '2026-12-29', narrow)).toMatchObject({ status: 'valid', reason: 'valid' })
    // Inside a configured window the general reason wins.
    expect(certificateStatus(passport('2027-06-30'), '2027-04-01', narrow)).toMatchObject({ reason: 'alert_window', windowMonths: 3 })
    // A COC with the same dates is still valid.
    expect(certificateStatus(cert({ expiryDate: '2027-06-30' }), '2026-12-30', narrow).status).toBe('valid')
  })

  it('with the default windows the 6-month window is a normal alert window', () => {
    expect(certificateStatus(passport('2027-06-30'), '2026-12-30', DEFAULT)).toMatchObject({ reason: 'alert_window', windowMonths: 6 })
  })

  it('adds a 6-month alert date for passports and visas', () => {
    expect(alertDates(passport('2027-06-30'), narrow).map((a) => [a.date, a.months])).toEqual([
      ['2026-12-30', 6],
      ['2027-03-30', 3],
      ['2027-05-30', 1],
      ['2027-06-30', null],
    ])
    for (const typeKey of ['visa_us_c1d', 'visa_schengen', 'visa_other']) {
      expect(alertDates(cert({ typeKey, category: 'identity', expiryDate: '2027-06-30' }), narrow)[0]?.months).toBe(6)
    }
    expect(alertDates(cert({ typeKey: 'sirb', category: 'identity', expiryDate: '2027-06-30' }), narrow)[0]?.months).toBe(3)
  })

  it('applies to custom identity documents named as a passport or visa, not to others', () => {
    const customVisa = cert({ typeKey: null, customType: 'Australian visa', category: 'identity', expiryDate: '2027-06-30' })
    const customCourse = cert({ typeKey: null, customType: 'Visa processing course', category: 'stcw', expiryDate: '2027-06-30' })
    expect(certificateStatus(customVisa, '2026-12-30', narrow).reason).toBe('six_month_rule')
    expect(certificateStatus(customCourse, '2026-12-30', narrow).status).toBe('valid')
  })
})

describe('no expiry, missing and bad dates, superseded, revalidation', () => {
  it('"No expiry" is always valid-neutral and has no alerts, whatever else is stored', () => {
    const c = cert({ noExpiry: true, expiryDate: '2020-01-01', revalidationDate: '2020-01-01' })
    expect(certificateStatus(c, '2027-01-01', DEFAULT)).toMatchObject({ status: 'no_expiry', kind: 'ok', reason: 'no_expiry', daysLeft: null, nextAlertDate: null })
    expect(alertDates(c, DEFAULT)).toEqual([])
  })

  it('no expiry date entered → neutral with reason missing_date; unreadable → invalid_date', () => {
    expect(certificateStatus(cert({ expiryDate: null }), '2027-01-01', DEFAULT)).toMatchObject({ status: 'no_expiry', kind: 'neutral', reason: 'missing_date' })
    expect(certificateStatus(cert({ expiryDate: '2027-02-30' }), '2027-01-01', DEFAULT)).toMatchObject({ reason: 'invalid_date', daysLeft: null })
    expect(certificateStatus(cert(), 'not-a-date', DEFAULT)).toMatchObject({ reason: 'invalid_date' })
    expect(alertDates(cert({ expiryDate: '15/03/2027' }), DEFAULT)).toEqual([])
  })

  it('superseded records keep their computed status but raise no alerts', () => {
    const old = cert({ supersededById: 'newer' })
    expect(certificateStatus(old, '2027-03-16', DEFAULT)).toMatchObject({ status: 'expired', superseded: true, nextAlertDate: null })
    expect(certificateStatus(old, '2027-01-01', DEFAULT).nextAlertDate).toBeNull()
    expect(alertDates(old, DEFAULT)).toEqual([])
  })

  it('a revalidation date earlier than the expiry drives the status', () => {
    const c = cert({ expiryDate: '2028-01-01', revalidationDate: '2027-03-15' })
    expect(certificateDueDate(c)).toEqual({ date: '2027-03-15', kind: 'revalidation' })
    expect(certificateStatus(c, '2027-03-16', DEFAULT)).toMatchObject({ status: 'expired', dueKind: 'revalidation' })
    expect(alertDates(c, DEFAULT).every((a) => a.dueKind === 'revalidation')).toBe(true)
    // A later revalidation date is ignored.
    expect(certificateDueDate(cert({ revalidationDate: '2030-01-01' }))).toEqual({ date: '2027-03-15', kind: 'expiry' })
    // Revalidation alone works too.
    expect(certificateDueDate(cert({ expiryDate: null, revalidationDate: '2027-01-01' }))).toEqual({ date: '2027-01-01', kind: 'revalidation' })
    // R2-09: an unparseable expiry is never hidden behind a valid revalidation date.
    const broken = cert({ expiryDate: '2027-02-30', revalidationDate: '2027-01-01' })
    expect(certificateDueDate(broken)).toBeNull()
    expect(certificateStatus(broken, '2026-12-13', { monthsBefore: [6, 3, 1], onDay: true })).toMatchObject({ reason: 'invalid_date', kind: 'neutral', dueDate: null })
    expect(certificateDueDate(cert({ expiryDate: '', revalidationDate: '2027-01-01' }))).toEqual({ date: '2027-01-01', kind: 'revalidation' })
  })

  it('passes the workflow flag through and maps statuses to status tokens', () => {
    expect(certificateStatus(cert({ workflow: 'in_renewal' }), '2027-04-01', DEFAULT)).toMatchObject({ status: 'expired', workflow: 'in_renewal' })
    expect(certificateStatus(cert(), '2027-04-01', DEFAULT).workflow).toBe('none')
    expect(statusKindOf('valid')).toBe('ok')
    expect(statusKindOf('expiring_soon')).toBe('due')
    expect(statusKindOf('expired')).toBe('overdue')
    expect(statusKindOf('no_expiry')).toBe('ok')
    expect(['valid', 'expiring_soon', 'expired', 'no_expiry'].map((x) => toKitHealth(x as never))).toEqual(['valid', 'expiringSoon', 'expired', 'noExpiry'])
    expect(['none', 'in_renewal', 'submitted_to_agency'].map((x) => toKitWorkflow(x as never))).toEqual([null, 'inRenewal', 'submittedToAgency'])
    expect(['valid', 'no_expiry', 'expired', 'expiring_soon'].sort((a, b) => certificateStatusRank(a as never) - certificateStatusRank(b as never))).toEqual([
      'expired',
      'expiring_soon',
      'valid',
      'no_expiry',
    ])
  })
})

describe('alertDates', () => {
  it('lists each window and the day itself, oldest first, without duplicates', () => {
    expect(alertDates(cert(), DEFAULT)).toEqual([
      { date: '2026-09-15', months: 6, dueKind: 'expiry', dueDate: '2027-03-15' },
      { date: '2026-12-15', months: 3, dueKind: 'expiry', dueDate: '2027-03-15' },
      { date: '2027-02-15', months: 1, dueKind: 'expiry', dueDate: '2027-03-15' },
      { date: '2027-03-15', months: null, dueKind: 'expiry', dueDate: '2027-03-15' },
    ])
    expect(alertDates(cert(), { monthsBefore: [1, 1, 3, 0, -2, 1.5], onDay: false }).map((a) => a.months)).toEqual([3, 1])
  })
})

describe('documentsForNextContract', () => {
  const until = '2027-04-01'

  it('flags a record that expires before the reference date; the date itself passes', () => {
    const issues = documentsForNextContract([cert({ expiryDate: '2027-03-31' }), cert({ expiryDate: '2027-04-01' }), cert({ expiryDate: '2027-04-02' })], until)
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ reason: 'expires_before', dueDate: '2027-03-31', daysShort: 1 })
  })

  it('passports and visas need 6 months left at the reference date', () => {
    const fail = passport('2027-09-30')
    const pass = passport('2027-10-01')
    const issues = documentsForNextContract([fail, pass], until)
    expect(issues.map((i) => i.certificate)).toEqual([fail])
    expect(issues[0]).toMatchObject({ reason: 'six_month_rule', daysShort: 1 })
    // A COC with the same dates passes.
    expect(documentsForNextContract([cert({ expiryDate: '2027-09-30' })], until)).toEqual([])
  })

  it('handles a month-end sign-off into a leap February', () => {
    expect(documentsForNextContract([passport('2028-02-28')], '2027-08-31')).toHaveLength(1)
    expect(documentsForNextContract([passport('2028-02-29')], '2027-08-31')).toEqual([])
  })

  it('skips "No expiry" and superseded records; reports missing dates unless told not to', () => {
    const certs = [cert({ noExpiry: true, expiryDate: null }), cert({ supersededById: 'n', expiryDate: '2020-01-01' }), cert({ expiryDate: null })]
    expect(documentsForNextContract(certs, until).map((i) => i.reason)).toEqual(['missing_date'])
    expect(documentsForNextContract(certs, until, { includeMissingDates: false })).toEqual([])
  })

  it('reports already-expired records as expired when today is given, and sorts by due date', () => {
    const a = cert({ expiryDate: '2027-03-01' })
    const b = cert({ expiryDate: '2026-12-01' })
    const c = cert({ expiryDate: null })
    const issues = documentsForNextContract([a, c, b], until, { today: '2027-01-15' })
    expect(issues.map((i) => [i.certificate, i.reason])).toEqual([
      [b, 'expired'],
      [a, 'expires_before'],
      [c, 'missing_date'],
    ])
  })

  it('uses the revalidation date when it comes first, and ignores an invalid reference date', () => {
    const c = cert({ expiryDate: '2030-01-01', revalidationDate: '2027-02-01' })
    expect(documentsForNextContract([c], until)[0]).toMatchObject({ reason: 'expires_before', dueKind: 'revalidation' })
    expect(documentsForNextContract([c], '2027-13-01')).toEqual([])
  })
})
