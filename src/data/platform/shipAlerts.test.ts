import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    schedule: vi.fn(),
    cancel: vi.fn(),
    getPending: vi.fn(),
  },
}))
vi.mock('./capacitor', () => ({ isNative: vi.fn(() => false) }))

import { LocalNotifications } from '@capacitor/local-notifications'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { createCertificate } from '@/data/repositories/certificates'
import { createLsaItem } from '@/data/repositories/lsaItems'
import { setSetting } from '@/data/repositories/settings'
import { createShipCertificate } from '@/data/repositories/shipCertificates'
import { SETTINGS } from '@/domain/settings'
import type { LsaDue, LsaItem, ShipCertificate } from '@/domain/types'
import { i18n, initI18n } from '@/i18n'
import { makeTestDb, seedAssignment } from '@/test/utils'
import { isNative } from './capacitor'
import { CERT_ALERT_ID_MAX, certificateAlertId, rescheduleAllAlerts, rescheduleCertificateAlerts, resetCertificateAlertsScheduler } from './certificateAlerts'
import { BACKUP_REMINDER_ID } from './notifications'
import { SHIP_ALERT_ID_MAX, SHIP_ALERT_ID_MIN, isShipAlertId, makeShipAlertText, planShipAlerts, shipAlertId } from './shipAlerts'

const NOW = new Date('2026-12-13T08:00:00.000Z')
const SETTINGS_ON = { alerts: { monthsBefore: [6, 3, 1], onDay: true }, certificates: { notifyHour: 9 }, time: { zoneOffsetMinutes: 0 }, shipAlerts: { equipment: true, certificates: true, surveyWindows: true } }
const t = (key: string, o?: Record<string, unknown>): string => i18n.t(key, o ?? {})

function item(over: Partial<LsaItem>): LsaItem {
  return { id: 'i', shipId: 's', category: 'lsa', typeKey: 'liferaft', customType: null, location: 'Port', quantity: 1, serialNumber: 'LR-SECRET-99', makeModel: null, manufactureDate: null, statusOverride: 'none', notes: null, createdAt: 't', updatedAt: 't', ...over }
}
function due(over: Partial<LsaDue>): LsaDue {
  return { id: 'd', shipId: 's', itemId: 'i', kind: 'service', customLabel: null, mode: 'interval', intervalMonths: 12, lastDoneDate: '2026-02-13', expiryDate: null, overrideNextDue: null, position: 0, notes: null, createdAt: 't', updatedAt: 't', ...over }
}
function cert(over: Partial<ShipCertificate>): ShipCertificate {
  return { id: 'c', shipId: 's', typeKey: 'safety_equipment', customName: null, number: 'SE-SECRET-1', issuingAuthority: null, issueDate: '2024-06-15', expiryDate: '2029-06-14', noExpiry: false, surveyMode: 'annual', intermediateYear: null, windowOverrides: {}, notes: null, createdAt: 't', updatedAt: 't', ...over }
}

beforeEach(async () => {
  await initI18n('en')
})

describe('planShipAlerts', () => {
  it('writes plain text with the type and what falls due, never a serial, location or number', () => {
    const register = {
      items: [
        { item: item({ id: 'raft' }), dues: [due({ id: 'svc' })] },
        { item: item({ id: 'epirb', typeKey: 'epirb' }), dues: [due({ id: 'bat', kind: 'battery_expiry', mode: 'expiry', expiryDate: '2027-03-13' })] },
        { item: item({ id: 'fl', typeKey: 'hand_flare' }), dues: [due({ id: 'exp', kind: 'expiry', mode: 'expiry', expiryDate: '2027-01-13' })] },
      ],
      certificates: [cert({})],
    }
    const plan = planShipAlerts(register, SETTINGS_ON, NOW, makeShipAlertText(t), t)
    const bodies = plan.map((p) => p.body)
    expect(bodies).toContain('Liferaft service due in 1 month')
    expect(bodies).toContain('Liferaft service due today')
    // Fixed dates and certificates use the long window (3 months by default, lead decision 9).
    expect(bodies).toContain('EPIRB battery expires in 3 months')
    expect(bodies).not.toContain('Liferaft service due in 3 months')
    expect(bodies).toContain('Hand flare expires today')
    expect(bodies).toContain('Safety Equipment survey window opens today')
    expect(bodies).toContain('Safety Equipment expires in 3 months')
    expect(bodies).not.toContain('Safety Equipment expires in 6 months')
    expect(JSON.stringify(plan)).not.toMatch(/SECRET|Port/)
    expect(plan.find((p) => p.body === 'Liferaft service due in 1 month')).toMatchObject({ at: new Date('2027-01-13T09:00:00.000Z'), href: '/ship/equipment/raft', kind: 'equipment' })
    expect(plan.find((p) => p.kind === 'survey')).toMatchObject({ date: '2027-03-14', href: '/ship/certificates/c', title: 'Survey window' })
    expect(plan.every((p) => isShipAlertId(p.id))).toBe(true)
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length)
    expect(plan.map((p) => p.at.getTime())).toEqual([...plan.map((p) => p.at.getTime())].sort((a, b) => a - b))
  })

  it('follows shipAlerts.dueSoon: the short window for a 12-month service, the long one for a 30-month interval', () => {
    const register = {
      items: [
        { item: item({ id: 'raft' }), dues: [due({ id: 'svc', lastDoneDate: '2026-06-13' })] },
        { item: item({ id: 'falls', typeKey: 'davit_falls' }), dues: [due({ id: 'e4e', kind: 'end_for_end', intervalMonths: 30, lastDoneDate: '2025-01-13' })] },
      ],
      certificates: [],
    }
    const rule = { ...SETTINGS_ON, shipAlerts: { ...SETTINGS_ON.shipAlerts, dueSoon: { shortIntervalMonths: 2, longMonths: 6 } } }
    const plan = planShipAlerts(register, rule, NOW, makeShipAlertText(t), t)
    expect(plan.map((p) => [p.key, p.date, p.body])).toEqual([
      ['due:svc', '2027-04-13', 'Liferaft service due in 2 months'],
      ['due:e4e', '2027-01-13', 'Davit falls end-for-end turn due in 6 months'],
      ['due:svc', '2027-06-13', 'Liferaft service due today'],
      ['due:e4e', '2027-07-13', 'Davit falls end-for-end turn due today'],
    ].sort((a, b) => String(a[1]).localeCompare(String(b[1]))))
  })

  it('respects the three switches, skips flagged equipment and done windows, and only plans the future', () => {
    const register = {
      items: [{ item: item({ statusOverride: 'landed_for_service' }), dues: [due({})] }],
      certificates: [cert({ windowOverrides: { '3': { doneDate: '2027-03-20' } } })],
    }
    expect(planShipAlerts(register, SETTINGS_ON, NOW, makeShipAlertText(t), t).filter((p) => p.kind === 'equipment')).toEqual([])
    expect(planShipAlerts(register, SETTINGS_ON, NOW, makeShipAlertText(t), t).filter((p) => p.kind === 'survey').map((p) => p.date)).toEqual(['2028-03-14'])
    const off = { ...SETTINGS_ON, shipAlerts: { equipment: false, certificates: false, surveyWindows: false } }
    expect(planShipAlerts({ items: [{ item: item({}), dues: [due({})] }], certificates: [cert({})] }, off, NOW, makeShipAlertText(t), t)).toEqual([])
    const onlySurveys = { ...SETTINGS_ON, shipAlerts: { equipment: false, certificates: false, surveyWindows: true } }
    expect(new Set(planShipAlerts({ items: [], certificates: [cert({})] }, onlySurveys, NOW, makeShipAlertText(t), t).map((p) => p.kind))).toEqual(new Set(['survey']))
    // An alert at 09:00 today when it is already 10:00 is not planned.
    const late = new Date('2026-12-13T10:00:00.000Z')
    expect(planShipAlerts({ items: [{ item: item({}), dues: [due({ lastDoneDate: '2025-12-13' })] }], certificates: [] }, SETTINGS_ON, late, makeShipAlertText(t), t)).toEqual([])
  })

  it('custom labels are used (cut to 60 characters) and ids stay in their own range, unique under a cap', () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ item: item({ id: `i${i}`, customType: `Custom ${'x'.repeat(80)}`, typeKey: null }), dues: [due({ id: `d${i}`, customLabel: 'Load test' })] }))
    const plan = planShipAlerts({ items: many, certificates: [] }, SETTINGS_ON, NOW, makeShipAlertText(t), t, 50)
    expect(plan).toHaveLength(50)
    expect(new Set(plan.map((p) => p.id)).size).toBe(50)
    expect(plan[0]?.body.startsWith(`Custom ${'x'.repeat(53)} Load test due`)).toBe(true)
    expect(shipAlertId('due:a', '2027-01-01')).toBe(shipAlertId('due:a', '2027-01-01'))
    expect(SHIP_ALERT_ID_MIN).toBeGreaterThan(CERT_ALERT_ID_MAX)
    expect(SHIP_ALERT_ID_MAX).toBeLessThanOrEqual(2 ** 31 - 1)
    expect(isShipAlertId(certificateAlertId('x', '2027-01-01'))).toBe(false)
    expect(isShipAlertId(BACKUP_REMINDER_ID)).toBe(false)
  })
})

describe('the shared reschedule pass', () => {
  let db: SqlJsDatabase
  beforeEach(async () => {
    vi.clearAllMocks()
    resetCertificateAlertsScheduler()
    vi.mocked(isNative).mockReturnValue(true)
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [] })
    vi.mocked(LocalNotifications.schedule).mockResolvedValue({ notifications: [] })
    vi.mocked(LocalNotifications.cancel).mockResolvedValue(undefined)
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'granted' })
    db = await makeTestDb()
  })
  afterEach(async () => {
    await db.close()
  })

  it('plans the current ship’s alerts with the personal ones, cancels both ranges, and leaves the backup reminder', async () => {
    const contract = await seedAssignment(db)
    await createCertificate(db, { personId: contract.personId, typeKey: 'passport', expiryDate: '2027-06-30' })
    await createLsaItem(db, { shipId: contract.shipId, typeKey: 'liferaft' }, { dues: [{ kind: 'service', intervalMonths: 12, lastDoneDate: '2026-02-13' }] })
    await createShipCertificate(db, { shipId: contract.shipId, typeKey: 'safety_radio', issueDate: '2024-06-15', expiryDate: '2029-06-14' })
    const staleShip = shipAlertId('due:gone', '2027-01-01')
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [{ id: staleShip, title: '', body: '' }, { id: BACKUP_REMINDER_ID, title: '', body: '' }] })
    const result = await rescheduleAllAlerts(db, { now: () => NOW })
    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: staleShip }] })
    const scheduled = vi.mocked(LocalNotifications.schedule).mock.calls[0]?.[0].notifications ?? []
    expect(result.scheduled).toBe(scheduled.length)
    const ship = scheduled.filter((n) => isShipAlertId(n.id))
    expect(ship.map((n) => n.body)).toContain('Liferaft service due in 1 month')
    expect(ship.map((n) => n.body)).toContain('Safety Radio survey window opens today')
    expect(ship.every((n) => (n.extra as { shipHref: string }).shipHref.startsWith('/ship/'))).toBe(true)
    expect(scheduled.some((n) => (n.extra as { kind: string }).kind === 'certificate-alert')).toBe(true)
    expect(scheduled.every((n) => n.isExactNotification === false)).toBe(true)
    expect(rescheduleAllAlerts).toBe(rescheduleCertificateAlerts)
  })

  it('switching ship alerts off cancels them on the next pass', async () => {
    const contract = await seedAssignment(db)
    await createLsaItem(db, { shipId: contract.shipId, typeKey: 'liferaft' }, { dues: [{ kind: 'service', intervalMonths: 12, lastDoneDate: '2026-02-13' }] })
    await setSetting(db, 'shipAlerts', { ...SETTINGS.shipAlerts, equipment: false })
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW })).toEqual({ scheduled: 0, cancelled: 0 })
    expect(LocalNotifications.schedule).not.toHaveBeenCalled()
  })
})
