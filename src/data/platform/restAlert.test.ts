import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), schedule: vi.fn(), cancel: vi.fn(), getPending: vi.fn() },
}))
vi.mock('./capacitor', () => ({ isNative: vi.fn(() => true) }))

import { LocalNotifications } from '@capacitor/local-notifications'
import type { SqlJsDatabase } from '@/data/db/sqljs'
import { upsertWatchSchedule } from '@/data/repositories'
import { fillRestDays, saveRestDay } from '@/data/repositories/restDays'
import type { WorkBlock } from '@/domain/restHours'
import type { ShipAssignment } from '@/domain/types'
import { addDaysYmd } from '@/domain/ymd'
import { initI18n } from '@/i18n'
import { makeTestDb, seedAssignment } from '@/test/utils'

import { rescheduleCertificateAlerts, resetCertificateAlertsScheduler } from './certificateAlerts'
import { REST_ALERT_KIND, restTapPath } from './jobOrderTap'
import { REST_ALERT_ID, makeRestAlertText, planRestAlert } from './restAlert'

const TODAY = '2026-12-14'
const NOW = new Date(`${TODAY}T08:30:00.000Z`)
const UTC = { time: { zoneOffsetMinutes: 0 } }
const WATCH: WorkBlock[] = [
  { startMin: 240, endMin: 480 },
  { startMin: 960, endMin: 1200 },
]
const text = makeRestAlertText((key, o) => `${key} ${String(o?.time ?? '')}`.trim())
let db: SqlJsDatabase
let contract: ShipAssignment

const save = (day: string, work: WorkBlock[]) => saveRestDay(db, { personId: contract.personId, day, offsetMinutes: 0, work }, () => NOW.toISOString())

beforeEach(async () => {
  vi.clearAllMocks()
  resetCertificateAlertsScheduler()
  vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [] })
  vi.mocked(LocalNotifications.schedule).mockResolvedValue({ notifications: [] })
  vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'granted' })
  await initI18n('en')
  db = await makeTestDb()
  contract = await seedAssignment(db)
  await upsertWatchSchedule(db, { assignmentId: contract.id, pattern: '4-8' })
})
afterEach(() => db.close())

async function usualDays(): Promise<void> {
  await fillRestDays(db, Array.from({ length: 9 }, (_, i) => ({ personId: contract.personId, day: addDaysYmd(TODAY, i - 9)!, offsetMinutes: 0, work: WATCH })), () => NOW.toISOString())
}

describe('the warning before a breach', () => {
  it('comes an hour before the first breach the plan leads to, and gives the time only', async () => {
    await usualDays()
    // Cargo work between the watches: work 04–12 and 13–20. The rest of the last 24 h falls under 10 h at 15:00;
    // from 14:00 on the 24 h from 16:00 yesterday could no longer hold two rests of 10 h.
    await save(TODAY, [{ startMin: 240, endMin: 720 }, { startMin: 780, endMin: 1200 }])
    const plan = await planRestAlert(db, UTC, NOW, text)
    expect(plan).toMatchObject({ id: REST_ALERT_ID, extra: { kind: REST_ALERT_KIND } })
    const breach = new Date(plan!.at.getTime() + 3_600_000).toISOString().slice(11, 16)
    expect(['14:00', '15:00']).toContain(breach)
    expect(plan!.body).toBe(`rest:notifications.body ${breach}`)
    // Written in the ship's time.
    const east = await planRestAlert(db, { time: { zoneOffsetMinutes: 0 } }, NOW, text)
    expect(east?.at).toEqual(plan!.at)
  })

  it('is not planned without a record, without a breach, or when the hour before it has begun', async () => {
    expect(await planRestAlert(db, UTC, NOW, text)).toBeNull()
    await usualDays()
    await save(TODAY, WATCH)
    expect(await planRestAlert(db, UTC, NOW, text)).toBeNull()
    await save(TODAY, [{ startMin: 240, endMin: 720 }, { startMin: 780, endMin: 1200 }])
    expect(await planRestAlert(db, UTC, new Date(`${TODAY}T13:45:00.000Z`), text)).toBeNull()
  })

  it('is scheduled with the other alerts, inexact but not held back by sleep, and replaced on every pass', async () => {
    await usualDays()
    await save(TODAY, [{ startMin: 240, endMin: 720 }, { startMin: 780, endMin: 1200 }])
    vi.mocked(LocalNotifications.getPending).mockResolvedValue({ notifications: [{ id: REST_ALERT_ID, title: '', body: '' }, { id: 7001, title: '', body: '' }] })
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW })).toEqual({ scheduled: 1, cancelled: 1 })
    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: REST_ALERT_ID }] })
    const [alert] = vi.mocked(LocalNotifications.schedule).mock.calls[0]![0].notifications
    expect(alert).toMatchObject({ id: REST_ALERT_ID, title: 'Rest hours', isExactNotification: false, schedule: { allowWhileIdle: true } })
    expect(alert!.body).toMatch(/^By your plan you break a rest limit at 1[45]:00\. Check when you can rest\.$/)
    // Rested after all: the warning goes.
    vi.mocked(LocalNotifications.schedule).mockClear()
    await save(TODAY, WATCH)
    expect(await rescheduleCertificateAlerts(db, { now: () => NOW })).toEqual({ scheduled: 0, cancelled: 1 })
    expect(LocalNotifications.schedule).not.toHaveBeenCalled()
  })

  it('a tap opens Rest hours, and nothing else does', () => {
    expect(restTapPath({ kind: REST_ALERT_KIND })).toBe('/planner/rest')
    expect([restTapPath({ kind: 'backup-reminder' }), restTapPath(null), restTapPath('rest-alert')]).toEqual([null, null, null])
  })
})
