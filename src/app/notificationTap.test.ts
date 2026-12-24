import { afterEach, describe, expect, it, vi } from 'vitest'

import { listenForNotificationTaps, notificationTapPath, type NotificationTap } from './boot'
import { connectNavigator, pendingNavigation, requestNavigation, resetNavigationBridge } from './providers/navigationBridge'

afterEach(() => resetNavigationBridge())

const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0))
}

describe('notificationTapPath (R2-12)', () => {
  it('opens the certificate of an expiry alert, nothing else', () => {
    expect(notificationTapPath({ actionId: 'tap', notification: { extra: { kind: 'certificate-alert', certificateId: 'abc-123' } } })).toBe('/me/certificates/abc-123')
    expect(notificationTapPath({ actionId: 'tap', notification: { extra: { kind: 'backup-reminder' } } })).toBeNull()
    expect(notificationTapPath({ notification: { extra: { certificateId: '../settings' } } })).toBeNull()
    expect(notificationTapPath({ notification: { extra: null } })).toBeNull()
    expect(notificationTapPath({})).toBeNull()
  })

  it('opens the job of a job order reminder', () => {
    expect(notificationTapPath({ actionId: 'tap', notification: { extra: { kind: 'job-order-reminder', jobOrderId: 'j-1' } } })).toBe('/planner/jobs/j-1')
    expect(notificationTapPath({ notification: { extra: { jobOrderId: '../../settings' } } })).toBeNull()
    expect(notificationTapPath({ actionId: 'tap', notification: { extra: { kind: 'rest-alert' } } })).toBe('/planner/rest')
  })
})

describe('listenForNotificationTaps', () => {
  it('navigates on a tap and removes the listener when stopped', async () => {
    let listener: ((tap: NotificationTap) => void) | null = null
    const remove = vi.fn(async () => undefined)
    const navigate = vi.fn()
    const stop = listenForNotificationTaps({
      addListener: async (_event, cb) => {
        listener = cb
        return { remove }
      },
      navigate,
    })
    await settle()
    listener!({ actionId: 'tap', notification: { extra: { certificateId: 'c1' } } })
    listener!({ actionId: 'tap', notification: { extra: {} } })
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/me/certificates/c1')
    stop()
    expect(remove).toHaveBeenCalled()
  })

  it('never throws when the plugin is missing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const stop = listenForNotificationTaps(Promise.reject(new Error('plugin not implemented')))
    await settle()
    stop()
    vi.restoreAllMocks()
  })
})

describe('navigation bridge', () => {
  it('keeps a request made before the router exists and carries it out on connect', () => {
    requestNavigation('/me/certificates/early')
    expect(pendingNavigation()).toBe('/me/certificates/early')
    const navigate = vi.fn()
    const disconnect = connectNavigator(navigate)
    expect(navigate).toHaveBeenCalledWith('/me/certificates/early')
    expect(pendingNavigation()).toBeNull()
    requestNavigation('/me/certificates/later')
    expect(navigate).toHaveBeenLastCalledWith('/me/certificates/later')
    disconnect()
    requestNavigation('/me/certificates/after')
    expect(navigate).toHaveBeenCalledTimes(2)
    expect(pendingNavigation()).toBe('/me/certificates/after')
  })
})

describe('notification taps: ship alerts left from the removed Phase 3 features', () => {
  it('opens nothing for a ship alert; a certificate alert still opens its document', () => {
    expect(notificationTapPath({ notification: { extra: { kind: 'ship-alert', shipHref: '/ship/equipment/abc-1' } } })).toBeNull()
    expect(notificationTapPath({ notification: { extra: { shipHref: '/ship/certificates/x' } } })).toBeNull()
    expect(notificationTapPath({ notification: { extra: { certificateId: 'c1' } } })).toBe('/me/certificates/c1')
  })
})
