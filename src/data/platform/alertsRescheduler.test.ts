import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Executor } from '@/data/repositories/_shared'
import { ALERT_SETTING_KEYS, cancelAlertsRescheduleRequest, isAlertSettingKey, requestAlertsReschedule } from './alertsRescheduler'

const db = {} as Executor

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cancelAlertsRescheduleRequest()
  vi.useRealTimers()
})

describe('requestAlertsReschedule', () => {
  it('knows which settings drive the alerts', () => {
    expect([...ALERT_SETTING_KEYS].sort()).toEqual(['alerts', 'certificates', 'time'])
    expect(isAlertSettingKey('time')).toBe(true)
    expect(isAlertSettingKey('language')).toBe(false)
    expect(isAlertSettingKey('shipAlerts')).toBe(false)
  })

  it('coalesces requests made in a row into one pass after the delay', async () => {
    const reschedule = vi.fn(async () => undefined)
    const load = vi.fn(async () => ({ rescheduleCertificateAlerts: reschedule }))
    requestAlertsReschedule(db, 100, load)
    vi.advanceTimersByTime(60)
    requestAlertsReschedule(db, 100, load)
    vi.advanceTimersByTime(60)
    expect(load).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(load).toHaveBeenCalledTimes(1)
    expect(reschedule).toHaveBeenCalledWith(db)
  })

  it('never throws when loading or rescheduling fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    requestAlertsReschedule(db, 10, async () => {
      throw new Error('chunk missing')
    })
    await vi.advanceTimersByTimeAsync(20)
    vi.restoreAllMocks()
  })
})
