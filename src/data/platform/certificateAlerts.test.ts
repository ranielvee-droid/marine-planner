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
import { createCertificate, renewCertificate } from '@/data/repositories/certificates'
import { setSetting } from '@/data/repositories/settings'
import type { Certificate } from '@/domain/types'
import { initI18n } from '@/i18n'
import { makeTestDb, seedPerson } from '@/test/utils'
import { BACKUP_REMINDER_ID } from './notifications'
import { isNative } from './capacitor'
import {
  CERT_ALERT_ID_MAX,
  CERT_ALERT_ID_MIN,
  RETIRED_SHIP_ALERT_ID_MAX,
  RETIRED_SHIP_ALERT_ID_MIN,
  cancelCertificateAlerts,
  certificateAlertId,
  isCertificateAlertId,
  isRetiredShipAlertId,
  makeAlertText,
  planCertificateAlerts,
  type LocalNotificationsApi,
  rescheduleCertificateAlerts,
  resetCertificateAlertsScheduler,
  settleCertificateAlerts,
  shipTimeToInstant,
} from './certificateAlerts'
import { deleteCertificate } from '@/data/repositories/certificates'

const NOW = new Date('2026-12-13T08:00:00.000Z')
const SETTINGS = { alerts: { monthsBefore: [6, 3, 1], onDay: true }, certificates: { notifyHour: 9 }, time: { zoneOffsetMinutes: 0 } }
const label = (c: Certificate): string => (c.typeKey === 'passport' ? 'Passport' : 'Document')
const text = makeAlertText((key, o) => `${key}|${JSON.stringify(o ?? {})}`)

function cert(over: Partial<Certificate>): Certificate {
  return {
    id: 'c1',
    personId: 'p',
    typeKey: 'passport',
    customType: null,
    category: 'identity',
    number: 'P0000000A',
    title: 'Republic of Example passport',
    issuingAuthority: null,
    placeOfIssue: null,
    trainingCentre: null,
    courseStartDate: null,
    courseEndDate: null,
    issueDate: null,
    expiryDate: '2027-06-30',
    noExpiry: false,
    revalidationDate: null,
    grade: null,
    workflow: 'none',
    originalLocation: 'with_me',
    originalLocationNote: null,
    supersededById: null,
    notes: null,
    createdAt: '',
    updatedAt: '',
    ...over,
  }
}

describe('ids and times', () => {
  it('ids are stable, in their own range, away from the backup reminder', () => {
    const id = certificateAlertId('c1', '2027-03-30')
    expect(certificateAlertId('c1', '2027-03-30')).toBe(id)
    expect(certificateAlertId('c1', '2027-03-31')).not.toBe(id)
    expect(id).toBeGreaterThanOrEqual(CERT_ALERT_ID_MIN)
    expect(id).toBeLessThanOrEqual(CERT_ALERT_ID_MAX)
    expect(CERT_ALERT_ID_MAX).toBeLessThan(2 ** 31)
    expect(isCertificateAlertId(BACKUP_REMINDER_ID)).toBe(false)
    expect(isCertificateAlertId(id)).toBe(true)
  })

  it('09:00 ship time is converted with the ship offset', () => {
    expect(shipTimeToInstant('2027-03-30', 9, 0)?.toISOString()).toBe('2027-03-30T09:00:00.000Z')
    expect(shipTimeToInstant('2027-03-30', 9, 8 * 60)?.toISOString()).toBe('2027-03-30T01:00:00.000Z')
    expect(shipTimeToInstant('2027-03-30', 9, -10 * 60)?.toISOString()).toBe('2027-03-30T19:00:00.000Z')
    expect(shipTimeToInstant('2027-03-01', 0, 14 * 60)?.toISOString()).toBe('2027-02-28T10:00:00.000Z')
    expect(shipTimeToInstant('bad', 9, 0)).toBeNull()
  })
})

describe('planCertificateAlerts', () => {
  it('plans every future alert at notifyHour, soonest first; past ones are skipped', () => {
    const plan = planCertificateAlerts([cert({})], SETTINGS, NOW, text, label)
    expect(plan.map((p) => p.at.toISOString())).toEqual(['2026-12-30T09:00:00.000Z', '2027-03-30T09:00:00.000Z', '2027-05-30T09:00:00.000Z', '2027-06-30T09:00:00.000Z'])
    // An alert earlier today (08:00 now, alert at 09:00) is still in the future.
    const today = planCertificateAlerts([cert({ expiryDate: '2026-12-13' })], SETTINGS, NOW, text, label)
    expect(today.map((p) => p.alert.months)).toEqual([null])
    const passedHour = planCertificateAlerts([cert({ expiryDate: '2026-12-13' })], SETTINGS, new Date('2026-12-13T09:00:00.000Z'), text, label)
    expect(passedHour).toEqual([])
  })

  it('no alerts for superseded, "No expiry" or expired records', () => {
    expect(planCertificateAlerts([cert({ supersededById: 'c2' }), cert({ id: 'c3', noExpiry: true, expiryDate: null }), cert({ id: 'c4', expiryDate: '2026-12-01' })], SETTINGS, NOW, text, label)).toEqual([])
  })

  it('text names the type only: never the number, title or notes', () => {
    const real = makeAlertText((key, o) => (key.endsWith('title') ? 'Document expiry' : `${String(o?.label)} expires in ${String(o?.count ?? 0)} months`))
    const plan = planCertificateAlerts([cert({ notes: 'secret note' })], SETTINGS, NOW, real, label)
    for (const p of plan) {
      const all = `${p.title} ${p.body}`
      expect(all).not.toContain('P0000000A')
      expect(all).not.toContain('Republic')
      expect(all).not.toContain('secret')
    }
    expect(plan[1]?.body).toBe('Passport expires in 3 months')
  })

  it('caps the number of alerts and keeps ids unique', () => {
    const many = Array.from({ length: 100 }, (_, i) => cert({ id: `c${i}` }))
    const plan = planCertificateAlerts(many, SETTINGS, NOW, text, label, 50)
    expect(plan).toHaveLength(50)
    expect(new Set(plan.map((p) => p.id)).size).toBe(50)
  })

  it('uses revalidation wording when the refresher comes first', () => {
    const plan = planCertificateAlerts([cert({ typeKey: 'coc', category: 'competency', expiryDate: '2030-01-01', revalidationDate: '2027-01-15' })], SETTINGS, NOW, text, label)
    expect(plan[0]?.body).toContain('certificates:notifications.revalidationInMonths')
    expect(plan.at(-1)?.body).toContain('certificates:notifications.revalidationToday')
  })
})

describe('rescheduleCertificateAlerts', () => {
  let db: SqlJsDatabase
  beforeEach(async () => {
    vi.clearAllMocks()
    vi.mocked(isNative).mockReturnValue(true)
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [] })
    vi.mocked(LocalNotifications.schedule).mockResolvedValue({ notifications: [] })
    vi.mocked(LocalNotifications.cancel).mockResolvedValue(undefined)
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'granted' })
    db = await makeTestDb()
    await initI18n('en')
  })
  afterEach(async () => {
    await db.close()
  })

  it('is a no-op on the web', async () => {
    vi.mocked(isNative).mockReturnValue(false)
    expect(await rescheduleCertificateAlerts(db)).toEqual({ scheduled: 0, cancelled: 0, skipped: 'web' })
    expect(await cancelCertificateAlerts()).toBe(0)
    expect(LocalNotifications.schedule).not.toHaveBeenCalled()
    expect(LocalNotifications.getPending).not.toHaveBeenCalled()
  })

  it('cancels only certificate alerts, then schedules the current set with English text', async () => {
    const personId = (await seedPerson(db)).id
    await createCertificate(db, { personId, typeKey: 'passport', number: 'P0000000A', expiryDate: '2027-06-30' })
    const stale = certificateAlertId('gone', '2027-01-01')
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [{ id: stale, title: '', body: '' }, { id: BACKUP_REMINDER_ID, title: '', body: '' }] })
    const result = await rescheduleCertificateAlerts(db, { now: () => NOW })
    expect(result).toEqual({ scheduled: 4, cancelled: 1 })
    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: stale }] })
    const scheduled = vi.mocked(LocalNotifications.schedule).mock.calls[0]?.[0].notifications ?? []
    expect(scheduled.map((n) => n.body)).toEqual(['Passport expires in 6 months', 'Passport expires in 3 months', 'Passport expires in 1 month', 'Passport expires today'])
    expect(scheduled.every((n) => n.title === 'Document expiry' && !JSON.stringify(n).includes('P0000000A'))).toBe(true)
    expect(scheduled[0]?.schedule?.at?.toISOString()).toBe('2026-12-30T09:00:00.000Z')
    // Inexact: never the exact-alarm permission or its settings screen.
    expect(scheduled.every((n) => n.isExactNotification === false && n.schedule?.allowWhileIdle === false)).toBe(true)
  })

  it('follows the settings (hour, ship offset, windows) and drops renewed records', async () => {
    const personId = (await seedPerson(db)).id
    const old = await createCertificate(db, { personId, typeKey: 'coc', expiryDate: '2027-02-15' })
    await renewCertificate(db, old.id, { expiryDate: '2031-02-15' })
    await setSetting(db, 'certificates', { notifyHour: 7 })
    await setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 120, use24h: true })
    await setSetting(db, 'alerts', { monthsBefore: [1], onDay: false })
    await rescheduleCertificateAlerts(db, { now: () => NOW })
    const scheduled = vi.mocked(LocalNotifications.schedule).mock.calls[0]?.[0].notifications ?? []
    expect(scheduled.map((n) => n.schedule?.at?.toISOString())).toEqual(['2031-01-15T05:00:00.000Z'])
  })

  it('without permission nothing is scheduled; plugin errors never throw', async () => {
    const personId = (await seedPerson(db)).id
    await createCertificate(db, { personId, typeKey: 'passport', expiryDate: '2027-06-30' })
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW, permission: async () => 'denied' })).toMatchObject({ scheduled: 0, skipped: 'permission' })
    vi.mocked(LocalNotifications.schedule).mockRejectedValue(new Error('plugin gone'))
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW })).toMatchObject({ scheduled: 0, skipped: 'error' })
    vi.mocked(LocalNotifications.getPending).mockRejectedValue(new Error('plugin gone'))
    expect(await cancelCertificateAlerts()).toBe(0)
  })

  it('cancels ship alerts left by the Phase 3 build and never schedules new ones', async () => {
    const personId = (await seedPerson(db)).id
    await createCertificate(db, { personId, typeKey: 'passport', expiryDate: '2027-06-30' })
    const leftover = RETIRED_SHIP_ALERT_ID_MIN + 42
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [{ id: leftover, title: '', body: '' }, { id: BACKUP_REMINDER_ID, title: '', body: '' }] })
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW })).toEqual({ scheduled: 4, cancelled: 1 })
    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: leftover }] })
    const scheduled = vi.mocked(LocalNotifications.schedule).mock.calls[0]?.[0].notifications ?? []
    expect(scheduled.every((n) => isCertificateAlertId(n.id) && !isRetiredShipAlertId(n.id))).toBe(true)
    expect(isRetiredShipAlertId(RETIRED_SHIP_ALERT_ID_MAX)).toBe(true)
    expect(isRetiredShipAlertId(CERT_ALERT_ID_MAX)).toBe(false)
  })

  it('with nothing to schedule it only cancels (and never asks for permission)', async () => {
    const permission = vi.fn(async () => 'granted' as const)
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW, permission })).toEqual({ scheduled: 0, cancelled: 0 })
    expect(permission).not.toHaveBeenCalled()
  })
})

/** An in-memory notification centre that yields between calls, so passes could interleave. */
function fakeNotifications() {
  const pending = new Map<number, { id: number; extra?: { certificateId?: string } }>()
  const log: string[] = []
  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
  const api = {
    getPending: async () => {
      log.push('getPending')
      await tick()
      return { notifications: [...pending.values()].map((n) => ({ id: n.id, title: '', body: '', extra: n.extra })) }
    },
    cancel: async ({ notifications }: { notifications: { id: number }[] }) => {
      log.push('cancel')
      await tick()
      for (const n of notifications) pending.delete(n.id)
    },
    schedule: async ({ notifications }: { notifications: { id: number; extra?: { certificateId?: string } }[] }) => {
      log.push('schedule')
      await tick()
      for (const n of notifications) pending.set(n.id, n)
      return { notifications: notifications.map((n) => ({ id: n.id })) }
    },
  }
  return { api: api as unknown as LocalNotificationsApi, pending, log }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

describe('rescheduleCertificateAlerts: overlapping passes (R2-04)', () => {
  let db: SqlJsDatabase
  beforeEach(async () => {
    resetCertificateAlertsScheduler()
    db = await makeTestDb()
    await initI18n('en')
  })
  afterEach(async () => {
    await settleCertificateAlerts()
    resetCertificateAlertsScheduler()
    await db.close()
  })

  const base = { isNative: () => true, now: () => NOW, text, typeLabel: label }

  it('a pass that waited on the permission dialog does not schedule a record deleted meanwhile', async () => {
    const personId = (await seedPerson(db)).id
    const keep = await createCertificate(db, { personId, typeKey: 'passport', expiryDate: '2027-06-30' })
    const gone = await createCertificate(db, { personId, typeKey: 'coc', expiryDate: '2027-03-31' })
    const fake = fakeNotifications()
    const dialog = deferred<'granted'>()
    const permission = vi.fn(() => dialog.promise)

    const first = rescheduleCertificateAlerts(db, { ...base, notifications: fake.api, permission })
    await vi.waitFor(() => expect(permission).toHaveBeenCalledTimes(1))
    // While the dialog is open the record is deleted, and the screen asks for a reschedule.
    await deleteCertificate(db, gone.id)
    const second = rescheduleCertificateAlerts(db, { ...base, notifications: fake.api, permission: async () => 'granted' })
    // The second pass waits: nothing has been scheduled or cancelled yet.
    expect(fake.log.filter((c) => c !== 'getPending')).toEqual([])
    dialog.resolve('granted')
    const [a, b] = await Promise.all([first, second])
    expect(a.scheduled).toBe(4)
    expect(b).toEqual({ scheduled: 4, cancelled: 4 })
    const ids = [...fake.pending.values()].map((n) => n.extra?.certificateId)
    expect(new Set(ids)).toEqual(new Set([keep.id]))
    // Never two passes at once: each cancel is followed by its own schedule.
    expect(fake.log.filter((c) => c !== 'getPending')).toEqual(['schedule', 'cancel', 'schedule'])
  })

  it('calls made during a pass share one follow-up pass that reads the latest data', async () => {
    const personId = (await seedPerson(db)).id
    const fake = fakeNotifications()
    await createCertificate(db, { personId, typeKey: 'passport', expiryDate: '2027-06-30' })
    const gate = deferred<'granted'>()
    const asked = vi.fn(() => gate.promise)
    const first = rescheduleCertificateAlerts(db, { ...base, notifications: fake.api, permission: asked })
    await vi.waitFor(() => expect(asked).toHaveBeenCalled())
    const granted = async () => 'granted' as const
    const c2 = rescheduleCertificateAlerts(db, { ...base, notifications: fake.api, permission: granted })
    const c3 = rescheduleCertificateAlerts(db, { ...base, notifications: fake.api, permission: granted })
    const c4 = rescheduleCertificateAlerts(db, { ...base, notifications: fake.api, permission: granted })
    expect(c3).toBe(c2)
    expect(c4).toBe(c2)
    gate.resolve('granted')
    await Promise.all([first, c2])
    // The first pass and one follow-up pass, not four.
    expect(fake.log.filter((c) => c === 'schedule')).toHaveLength(2)
    expect(fake.pending.size).toBe(4)
    // A call after everything settled starts a fresh pass.
    const later = rescheduleCertificateAlerts(db, { ...base, notifications: fake.api, permission: granted })
    expect(later).not.toBe(c2)
    expect(await later).toEqual({ scheduled: 4, cancelled: 4 })
  })
})
