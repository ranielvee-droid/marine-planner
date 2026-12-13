import { describe, expect, it } from 'vitest'
import { alertDates, certificateStatus, documentsForNextContract, type ExpiryInput } from '@/domain/expiry'
import { todayYmd } from '@/lib/dates'
import { certificateAlertId, planCertificateAlerts, shipTimeToInstant, makeAlertText } from '@/data/platform/certificateAlerts'
import type { Certificate } from '@/domain/types'

const A = { monthsBefore: [6, 3, 1], onDay: true }
const c = (o: Partial<ExpiryInput> = {}): ExpiryInput => ({ typeKey: 'coc', customType: null, category: 'competency', expiryDate: null, noExpiry: false, revalidationDate: null, supersededById: null, ...o })
const out: string[] = []
const log = (s: string) => out.push(s)

describe('review: expiry boundaries', () => {
  it('today/yesterday/tomorrow', () => {
    const today = '2026-12-13'
    for (const [label, exp] of [['today', '2026-12-13'], ['yesterday', '2026-12-12'], ['tomorrow', '2026-12-14']] as const) {
      const s = certificateStatus(c({ expiryDate: exp }), today, A)
      log(`${label}: ${s.status} ${s.reason} days=${s.daysLeft} window=${s.windowMonths} next=${s.nextAlertDate}`)
    }
    expect(certificateStatus(c({ expiryDate: '2026-12-13' }), '2026-12-13', A)).toMatchObject({ status: 'expiring_soon', daysLeft: 0, reason: 'due_today' })
    expect(certificateStatus(c({ expiryDate: '2026-12-12' }), '2026-12-13', A)).toMatchObject({ status: 'expired', daysLeft: -1 })
    expect(certificateStatus(c({ expiryDate: '2026-12-14' }), '2026-12-13', A)).toMatchObject({ status: 'expiring_soon', daysLeft: 1, windowMonths: 1 })
    // onDay false, due today: still expiring soon
    expect(certificateStatus(c({ expiryDate: '2026-12-13' }), '2026-12-13', { monthsBefore: [], onDay: false }).status).toBe('expiring_soon')
  })

  it('31 Jan +/- 1 month and month-end clamps', () => {
    // expiry 2027-03-31, 1-month window starts 2027-02-28 (clamped)
    const ad = alertDates(c({ expiryDate: '2027-03-31' }), A).map((a) => `${a.date}:${a.months}`)
    log('alerts for 2027-03-31: ' + ad.join(', '))
    expect(ad).toEqual(['2026-09-30:6', '2026-12-31:3', '2027-02-28:1', '2027-03-31:null'])
    expect(certificateStatus(c({ expiryDate: '2027-03-31' }), '2027-02-27', A).windowMonths).toBe(3)
    expect(certificateStatus(c({ expiryDate: '2027-03-31' }), '2027-02-28', A).windowMonths).toBe(1)
    // expiry 2027-02-28 -> 1 month before = 2027-01-28 (not 01-31)
    expect(alertDates(c({ expiryDate: '2027-02-28' }), A).map((a) => a.date)).toEqual(['2026-08-28', '2026-11-28', '2027-01-28', '2027-02-28'])
  })

  it('29 Feb', () => {
    const ad = alertDates(c({ expiryDate: '2028-02-29' }), A).map((a) => a.date)
    log('alerts for 2028-02-29: ' + ad.join(', '))
    expect(ad).toEqual(['2027-08-29', '2027-11-29', '2028-01-29', '2028-02-29'])
    // passport issued 2028-02-29 valid 10y -> 2038-02-28 in typical admin; check 6-month rule window
    const pp = c({ typeKey: 'passport', category: 'identity', expiryDate: '2029-02-28' })
    expect(certificateStatus(pp, '2028-08-28', { monthsBefore: [1], onDay: true })).toMatchObject({ status: 'expiring_soon', reason: 'six_month_rule' })
    expect(certificateStatus(pp, '2028-08-27', { monthsBefore: [1], onDay: true }).status).toBe('valid')
  })

  it('6-month rule passport/visa, even with windows off', () => {
    const off = { monthsBefore: [] as number[], onDay: false }
    const pp = c({ typeKey: 'passport', category: 'identity', expiryDate: '2027-06-13' })
    expect(certificateStatus(pp, '2026-12-13', off)).toMatchObject({ status: 'expiring_soon', reason: 'six_month_rule', windowMonths: 6 })
    expect(certificateStatus(pp, '2026-12-12', off).status).toBe('valid')
    expect(alertDates(pp, off).map((a) => `${a.date}:${a.months}`)).toEqual(['2026-12-13:6'])
    const visa = c({ typeKey: 'visa_schengen', category: 'identity', expiryDate: '2027-06-13' })
    expect(certificateStatus(visa, '2026-12-13', off).status).toBe('expiring_soon')
    const sirb = c({ typeKey: 'sirb', category: 'identity', expiryDate: '2027-06-13' })
    expect(certificateStatus(sirb, '2026-12-13', off).status).toBe('valid')
    // custom identity "Visa" label
    const custom = c({ typeKey: null, customType: 'Australian visa', category: 'identity', expiryDate: '2027-06-13' })
    log('custom identity visa: ' + certificateStatus(custom, '2026-12-13', off).status)
    const customOther = c({ typeKey: null, customType: 'Work visa', category: 'other', expiryDate: '2027-06-13' })
    log('custom other-category visa: ' + certificateStatus(customOther, '2026-12-13', off).status)
    // next contract: passport needs 6 months at sign-off
    const issues = documentsForNextContract([pp as never], '2026-12-14', { today: '2026-12-13' })
    log('next contract passport exp 2027-06-13, until 2026-12-14: ' + JSON.stringify(issues.map((i) => [i.reason, i.daysShort])))
    expect(issues[0]?.reason).toBe('six_month_rule')
    expect(documentsForNextContract([pp as never], '2026-12-13', { today: '2026-12-13' })).toEqual([])
  })

  it('no expiry, missing, revalidation earlier', () => {
    expect(certificateStatus(c({ noExpiry: true, revalidationDate: '2026-12-01' }), '2026-12-13', A)).toMatchObject({ status: 'no_expiry', kind: 'ok' })
    expect(alertDates(c({ noExpiry: true, revalidationDate: '2027-01-01' }), A)).toEqual([])
    expect(certificateStatus(c(), '2026-12-13', A)).toMatchObject({ status: 'no_expiry', kind: 'neutral', reason: 'missing_date' })
    const r = certificateStatus(c({ expiryDate: '2030-01-01', revalidationDate: '2027-01-10' }), '2026-12-13', A)
    log('revalidation earlier: ' + JSON.stringify(r))
    expect(r).toMatchObject({ status: 'expiring_soon', dueKind: 'revalidation', dueDate: '2027-01-10', daysLeft: 28 })
    expect(certificateStatus(c({ expiryDate: '2030-01-01', revalidationDate: '2026-12-01' }), '2026-12-13', A).status).toBe('expired')
    // revalidation later than expiry is ignored
    expect(certificateStatus(c({ expiryDate: '2027-01-10', revalidationDate: '2030-01-01' }), '2026-12-13', A).dueKind).toBe('expiry')
    // invalid expiry with valid revalidation
    log('invalid expiry + valid revalidation: ' + JSON.stringify(certificateStatus(c({ expiryDate: '2026-02-30', revalidationDate: '2030-01-01' }), '2026-12-13', A)))
  })

  it('ship-time offsets UTC+14 / UTC-12', () => {
    const now = new Date('2026-12-13T10:30:00Z')
    const plus14 = todayYmd(840, now)
    const minus12 = todayYmd(-720, now)
    log(`now 10:30Z: +14 → ${plus14}, -12 → ${minus12}`)
    expect(plus14).toBe('2026-12-14')
    expect(minus12).toBe('2026-12-12')
    expect(todayYmd(840, new Date('2026-12-13T09:59:59Z'))).toBe('2026-12-13')
    expect(todayYmd(840, new Date('2026-12-13T10:00:00Z'))).toBe('2026-12-14')
    expect(todayYmd(-720, new Date('2026-12-13T11:59:59Z'))).toBe('2026-12-12')
    expect(todayYmd(-720, new Date('2026-12-13T12:00:00Z'))).toBe('2026-12-13')
    const cert = c({ expiryDate: '2026-12-13' })
    expect(certificateStatus(cert, plus14, A).status).toBe('expired')
    expect(certificateStatus(cert, minus12, A).daysLeft).toBe(1)
    expect(shipTimeToInstant('2026-12-13', 9, 840)?.toISOString()).toBe('2026-12-12T19:00:00.000Z')
    expect(shipTimeToInstant('2026-12-13', 9, -720)?.toISOString()).toBe('2026-12-13T21:00:00.000Z')
  })

  it('notification plan: stable ids, no numbers, no dup', () => {
    const certs = [
      { ...c({ typeKey: 'passport', category: 'identity', expiryDate: '2027-06-30' }), id: 'cert-a', personId: 'p', number: 'P1234567A', title: 'Passport of Sample Officer', workflow: 'none' },
      { ...c({ typeKey: null, customType: 'Company contract', category: 'company', expiryDate: '2027-03-31' }), id: 'cert-b', personId: 'p', number: 'X999', title: 'x', workflow: 'none' },
      { ...c({ expiryDate: '2027-03-31', supersededById: 'cert-b' }), id: 'cert-c', personId: 'p', number: 'Z', title: 'z', workflow: 'none' },
    ] as unknown as Certificate[]
    const settings = { alerts: A, certificates: { notifyHour: 9 }, time: { zoneOffsetMinutes: 480 } }
    const t = (k: string, o?: Record<string, unknown>) => `${k}|${JSON.stringify(o ?? {})}`
    const now = new Date('2026-12-13T00:00:00Z')
    const p1 = planCertificateAlerts(certs, settings, now, makeAlertText(t), (x) => x.customType ?? x.typeKey ?? '')
    const p2 = planCertificateAlerts(certs, settings, now, makeAlertText(t), (x) => x.customType ?? x.typeKey ?? '')
    expect(p1.map((p) => p.id)).toEqual(p2.map((p) => p.id))
    expect(new Set(p1.map((p) => p.id)).size).toBe(p1.length)
    for (const p of p1) {
      expect(p.title + p.body).not.toMatch(/P1234567A|X999|Sample Officer/)
    }
    expect(p1.some((p) => p.certificateId === 'cert-c')).toBe(false)
    log('plan: ' + p1.map((p) => `${p.certificateId} ${p.alert.date} ${p.at.toISOString()} id=${p.id}`).join(' | '))
    expect(certificateAlertId('cert-a', '2027-06-30')).toBe(certificateAlertId('cert-a', '2027-06-30'))
  })

  it('print', () => {
    console.log('\n' + out.join('\n'))
  })
})
