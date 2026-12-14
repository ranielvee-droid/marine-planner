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
import { createJobOrder, setJobOrderStatus, updateJobOrder } from '@/data/repositories/jobOrders'
import { setSetting } from '@/data/repositories/settings'
import type { JobOrder } from '@/domain/types'
import { initI18n } from '@/i18n'
import { makeTestDb, seedPerson } from '@/test/utils'

import { isNative } from './capacitor'
import { CERT_ALERT_ID_MIN, isCertificateAlertId, rescheduleCertificateAlerts, resetCertificateAlertsScheduler } from './certificateAlerts'
import { JOB_ALERT_ID_MAX, JOB_ALERT_ID_MIN, MAX_JOB_ALERTS, isJobOrderAlertId, jobOrderAlertId, jobOrderTapPath, makeJobAlertText, planJobOrderAlerts } from './jobOrderAlerts'
import { BACKUP_REMINDER_ID } from './notifications'

const NOW = new Date('2026-12-14T08:00:00.000Z')
const SETTINGS = { certificates: { notifyHour: 9 } }
const text = makeJobAlertText((key) => key)

function job(over: Partial<JobOrder>): JobOrder {
  return {
    id: 'j1',
    personId: 'p',
    assignmentId: null,
    title: 'Prepare the passage plan',
    details: 'Berth to berth, secret detail',
    givenBy: 'Master',
    start: null,
    due: { at: '2026-12-15T15:00:00.000Z', offsetMinutes: 0, hasTime: true },
    status: 'to_do',
    doneAt: null,
    notes: 'private note',
    reminder: 'hour_before',
    priority: 'normal',
    createdAt: 't',
    updatedAt: 't',
    ...over,
  }
}

describe('planJobOrderAlerts', () => {
  it('plans one reminder per job at its reminder time, with the title only', () => {
    const plan = planJobOrderAlerts([job({}), job({ id: 'j2', reminder: 'day_before' }), job({ id: 'j3', reminder: 'at_due' })], SETTINGS, NOW, text)
    expect(plan.map((p) => [p.jobOrderId, p.at.toISOString()])).toEqual([
      ['j2', '2026-12-14T15:00:00.000Z'],
      ['j1', '2026-12-15T14:00:00.000Z'],
      ['j3', '2026-12-15T15:00:00.000Z'],
    ])
    expect(plan.every((p) => p.body === 'Prepare the passage plan' && p.title === 'planner:notifications.title')).toBe(true)
    expect(JSON.stringify(plan)).not.toMatch(/secret detail|private note|Master/)
    expect(plan.every((p) => isJobOrderAlertId(p.id))).toBe(true)
    expect(new Set(plan.map((p) => p.id)).size).toBe(3)
  })

  it('skips no reminder, done jobs and reminder times already past; caps the count', () => {
    expect(planJobOrderAlerts([job({ reminder: 'none' }), job({ id: 'd', status: 'done' }), job({ id: 'past', due: { at: '2026-12-14T08:30:00.000Z', offsetMinutes: 0, hasTime: true } })], SETTINGS, NOW, text)).toEqual([])
    const many = Array.from({ length: MAX_JOB_ALERTS + 20 }, (_, i) => job({ id: `j${i}`, due: { at: new Date(Date.UTC(2027, 0, 1, 0, i)).toISOString(), offsetMinutes: 0, hasTime: true } }))
    expect(planJobOrderAlerts(many, SETTINGS, NOW, text)).toHaveLength(MAX_JOB_ALERTS)
  })

  it('a whole-day job reminds from the alert hour; an untitled one still says something', () => {
    const plan = planJobOrderAlerts([job({ title: '  ', reminder: 'at_due', due: { at: '2026-12-15T00:00:00.000Z', offsetMinutes: 0, hasTime: false } })], { certificates: { notifyHour: 7 } }, NOW, text)
    expect(plan[0]?.at.toISOString()).toBe('2026-12-15T07:00:00.000Z')
    expect(plan[0]?.body).toBe('planner:notifications.untitled')
  })

  it('uses its own id range, apart from the backup reminder and the document alerts', () => {
    expect(JOB_ALERT_ID_MAX).toBeLessThan(CERT_ALERT_ID_MIN)
    expect(BACKUP_REMINDER_ID).toBeLessThan(JOB_ALERT_ID_MIN)
    for (let i = 0; i < 200; i++) {
      const id = jobOrderAlertId(`job-${i}`, '2026-12-15T14:00:00.000Z')
      expect(isJobOrderAlertId(id) && !isCertificateAlertId(id)).toBe(true)
    }
    expect(isJobOrderAlertId(BACKUP_REMINDER_ID)).toBe(false)
    expect(jobOrderAlertId('a', 'x')).toBe(jobOrderAlertId('a', 'x'))
  })
})

describe('a tapped reminder opens the job', () => {
  it('routes /planner/jobs/<id>, and nothing for anything else', () => {
    expect(jobOrderTapPath({ kind: 'job-order-reminder', jobOrderId: 'abc-123' })).toBe('/planner/jobs/abc-123')
    expect(jobOrderTapPath({ jobOrderId: '../settings' })).toBeNull()
    expect(jobOrderTapPath({ certificateId: 'c1' })).toBeNull()
    expect(jobOrderTapPath(null)).toBeNull()
  })
})

describe('job reminders in the serialised alerts pass', () => {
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
    await initI18n('en')
  })
  afterEach(async () => {
    await db.close()
  })

  it('schedules job reminders with the documents in one pass, title only, opening the job', async () => {
    const personId = (await seedPerson(db)).id
    await createCertificate(db, { personId, typeKey: 'passport', number: 'P0000000A', expiryDate: '2027-06-30' })
    const passage = await createJobOrder(db, { personId, title: 'Prepare the passage plan', details: 'Hidden detail', due: { date: '2026-12-15', time: '15:00', offsetMinutes: 0 }, reminder: 'hour_before' })
    await createJobOrder(db, { personId, title: 'No reminder', due: { date: '2026-12-15', offsetMinutes: 0 } })
    const result = await rescheduleCertificateAlerts(db, { now: () => NOW })
    expect(result).toEqual({ scheduled: 5, cancelled: 0 })
    const scheduled = vi.mocked(LocalNotifications.schedule).mock.calls[0]?.[0].notifications ?? []
    const jobs = scheduled.filter((n) => isJobOrderAlertId(n.id))
    expect(jobs).toHaveLength(1)
    expect(jobs[0]).toMatchObject({ title: 'Job order reminder', body: 'Prepare the passage plan', extra: { kind: 'job-order-reminder', jobOrderId: passage.id }, isExactNotification: false })
    expect(jobs[0]?.schedule?.at?.toISOString()).toBe('2026-12-15T14:00:00.000Z')
    expect(JSON.stringify(jobs)).not.toContain('Hidden detail')
    expect(jobOrderTapPath(jobs[0]?.extra)).toBe(`/planner/jobs/${passage.id}`)
  })

  it('a reminder follows the job: moved, done or removed, the next pass re-plans it and cancels the old one', async () => {
    const personId = (await seedPerson(db)).id
    const passage = await createJobOrder(db, { personId, title: 'Plan', due: { date: '2026-12-15', time: '15:00', offsetMinutes: 0 }, reminder: 'at_due' })
    await rescheduleCertificateAlerts(db, { now: () => NOW })
    const first = vi.mocked(LocalNotifications.schedule).mock.calls[0]?.[0].notifications[0]
    expect(first?.schedule?.at?.toISOString()).toBe('2026-12-15T15:00:00.000Z')
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [{ id: first!.id, title: '', body: '' }, { id: BACKUP_REMINDER_ID, title: '', body: '' }] })
    await updateJobOrder(db, passage.id, { due: { date: '2026-12-16', time: '09:00', offsetMinutes: 0 } })
    await setSetting(db, 'time', { display: 'zone', zoneOffsetMinutes: 0, use24h: true })
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW })).toEqual({ scheduled: 1, cancelled: 1 })
    expect(LocalNotifications.cancel).toHaveBeenLastCalledWith({ notifications: [{ id: first!.id }] })
    expect(vi.mocked(LocalNotifications.schedule).mock.calls[1]?.[0].notifications[0]?.schedule?.at?.toISOString()).toBe('2026-12-16T09:00:00.000Z')
    await setJobOrderStatus(db, passage.id, 'done')
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW })).toMatchObject({ scheduled: 0 })
  })

  it('without notification permission, job reminders are not scheduled either', async () => {
    const personId = (await seedPerson(db)).id
    await createJobOrder(db, { personId, title: 'Plan', due: { date: '2026-12-15', time: '15:00', offsetMinutes: 0 }, reminder: 'at_due' })
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW, permission: async () => 'denied' })).toMatchObject({ scheduled: 0, skipped: 'permission' })
    expect(LocalNotifications.schedule).not.toHaveBeenCalled()
  })
})
