import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    schedule: vi.fn(),
    cancel: vi.fn(),
  },
}))
vi.mock('./capacitor', () => ({ isNative: vi.fn(() => false) }))

import { LocalNotifications } from '@capacitor/local-notifications'

import { isNative } from './capacitor'
import {
  BACKUP_REMINDER_ID,
  NOTIFICATION_SMALL_ICON,
  cancelBackupReminder,
  ensureNotificationPermission,
  scheduleBackupReminder,
} from './notifications'

const NOW = Date.parse('2026-12-12T10:00:00.000Z')
const now = () => NOW
const content = { title: 'Back up your data', body: 'Copy the latest backup to a USB-C drive.' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(isNative).mockReturnValue(false)
  vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'granted' })
  vi.mocked(LocalNotifications.requestPermissions).mockResolvedValue({ display: 'granted' })
  vi.mocked(LocalNotifications.schedule).mockResolvedValue({ notifications: [{ id: BACKUP_REMINDER_ID }] })
  vi.mocked(LocalNotifications.cancel).mockResolvedValue(undefined)
})

describe('on web', () => {
  it('reports notifications as unavailable and schedules nothing', async () => {
    expect(await ensureNotificationPermission()).toBe('unavailable')
    expect(await scheduleBackupReminder('2026-12-13T09:00:00.000Z', content, now)).toBeNull()
    await expect(cancelBackupReminder()).resolves.toBeUndefined()
    expect(LocalNotifications.checkPermissions).not.toHaveBeenCalled()
    expect(LocalNotifications.schedule).not.toHaveBeenCalled()
    expect(LocalNotifications.cancel).not.toHaveBeenCalled()
  })
})

describe('ensureNotificationPermission on native', () => {
  beforeEach(() => {
    vi.mocked(isNative).mockReturnValue(true)
  })

  it('returns granted without prompting when already granted', async () => {
    expect(await ensureNotificationPermission()).toBe('granted')
    expect(LocalNotifications.requestPermissions).not.toHaveBeenCalled()
  })

  it('prompts when the state is prompt and returns the answer', async () => {
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'prompt' })
    expect(await ensureNotificationPermission()).toBe('granted')
    expect(LocalNotifications.requestPermissions).toHaveBeenCalledTimes(1)

    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'prompt-with-rationale' })
    vi.mocked(LocalNotifications.requestPermissions).mockResolvedValue({ display: 'denied' })
    expect(await ensureNotificationPermission()).toBe('denied')
  })

  it('does not prompt again after a denial', async () => {
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'denied' })
    expect(await ensureNotificationPermission()).toBe('denied')
    expect(LocalNotifications.requestPermissions).not.toHaveBeenCalled()
  })

  it('returns unavailable when the plugin throws', async () => {
    vi.mocked(LocalNotifications.checkPermissions).mockRejectedValue(new Error('no plugin'))
    expect(await ensureNotificationPermission()).toBe('unavailable')
  })
})

describe('scheduleBackupReminder on native', () => {
  beforeEach(() => {
    vi.mocked(isNative).mockReturnValue(true)
  })

  it('schedules one inexact notification with the fixed id and icon', async () => {
    const id = await scheduleBackupReminder('2026-12-13T09:00:00.000Z', content, now)
    expect(id).toBe(BACKUP_REMINDER_ID)
    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: BACKUP_REMINDER_ID }] })
    expect(LocalNotifications.schedule).toHaveBeenCalledTimes(1)
    const call = vi.mocked(LocalNotifications.schedule).mock.calls[0]?.[0]
    const notification = call?.notifications[0]
    expect(notification).toMatchObject({
      id: BACKUP_REMINDER_ID,
      title: content.title,
      body: content.body,
      smallIcon: NOTIFICATION_SMALL_ICON,
      isExactNotification: false,
    })
    expect(notification?.schedule?.at).toBeInstanceOf(Date)
    expect(notification?.schedule?.at?.toISOString()).toBe('2026-12-13T09:00:00.000Z')
  })

  it('refuses past or invalid times without touching the plugin', async () => {
    expect(await scheduleBackupReminder('2026-12-12T09:59:59.000Z', content, now)).toBeNull()
    expect(await scheduleBackupReminder('2026-12-12T10:00:00.000Z', content, now)).toBeNull()
    expect(await scheduleBackupReminder('not a date', content, now)).toBeNull()
    expect(LocalNotifications.schedule).not.toHaveBeenCalled()
  })

  it('returns null when permission is not granted', async () => {
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'denied' })
    expect(await scheduleBackupReminder('2026-12-13T09:00:00.000Z', content, now)).toBeNull()
    expect(LocalNotifications.schedule).not.toHaveBeenCalled()
  })

  it('returns null when scheduling fails', async () => {
    vi.mocked(LocalNotifications.schedule).mockRejectedValue(new Error('exact alarms denied'))
    expect(await scheduleBackupReminder('2026-12-13T09:00:00.000Z', content, now)).toBeNull()
  })

  it('cancels by the fixed id and ignores cancel failures', async () => {
    await cancelBackupReminder()
    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: BACKUP_REMINDER_ID }] })
    vi.mocked(LocalNotifications.cancel).mockRejectedValue(new Error('nothing pending'))
    await expect(cancelBackupReminder()).resolves.toBeUndefined()
  })
})

describe('adversarial', () => {
  beforeEach(() => vi.mocked(isNative).mockReturnValue(true))

  it('does not schedule at exactly now, or for an empty or garbage time', async () => {
    expect(await scheduleBackupReminder(new Date(NOW).toISOString(), content, now)).toBeNull()
    expect(await scheduleBackupReminder('', content, now)).toBeNull()
    expect(await scheduleBackupReminder('tomorrow', content, now)).toBeNull()
    expect(LocalNotifications.schedule).not.toHaveBeenCalled()
  })

  it('treats prompt-with-rationale as askable, and a refusal as denied', async () => {
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'prompt-with-rationale' })
    vi.mocked(LocalNotifications.requestPermissions).mockResolvedValue({ display: 'denied' })
    expect(await ensureNotificationPermission()).toBe('denied')
    expect(await scheduleBackupReminder('2026-12-13T09:00:00.000Z', content, now)).toBeNull()
  })

  it('reports unavailable when the permission request itself rejects', async () => {
    vi.mocked(LocalNotifications.checkPermissions).mockResolvedValue({ display: 'prompt' })
    vi.mocked(LocalNotifications.requestPermissions).mockRejectedValue(new Error('no activity'))
    expect(await ensureNotificationPermission()).toBe('unavailable')
  })

  it('still schedules when cancelling the previous reminder fails', async () => {
    vi.mocked(LocalNotifications.cancel).mockRejectedValue(new Error('nothing pending'))
    expect(await scheduleBackupReminder('2026-12-13T09:00:00.000Z', content, now)).toBe(BACKUP_REMINDER_ID)
    expect(LocalNotifications.schedule).toHaveBeenCalledWith({
      notifications: [expect.objectContaining({ id: BACKUP_REMINDER_ID, smallIcon: NOTIFICATION_SMALL_ICON, isExactNotification: false })],
    })
  })

  it('returns null, not a throw, when scheduling fails', async () => {
    vi.mocked(LocalNotifications.schedule).mockRejectedValue(new Error('exact alarm denied'))
    expect(await scheduleBackupReminder('2026-12-13T09:00:00.000Z', content, now)).toBeNull()
  })
})
