import { LocalNotifications } from '@capacitor/local-notifications'

import { isNative } from './capacitor'

/** Fixed id so re-scheduling replaces the previous reminder instead of stacking. */
export const BACKUP_REMINDER_ID = 7001

/** Monochrome status-bar icon in android/app/src/main/res/drawable (also set in capacitor.config.ts). */
export const NOTIFICATION_SMALL_ICON = 'ic_stat_notify'

export type NotificationPermission = 'granted' | 'denied' | 'unavailable'

export interface ReminderContent {
  title: string
  body: string
}

/**
 * Checks, and if needed requests, permission to post notifications.
 * Android 13+ shows a system dialog on the first request; a previous denial is
 * reported as `denied` without prompting again. Web is always `unavailable`.
 */
export async function ensureNotificationPermission(): Promise<NotificationPermission> {
  if (!isNative()) return 'unavailable'
  try {
    const current = await LocalNotifications.checkPermissions()
    if (current.display === 'granted') return 'granted'
    if (current.display === 'denied') return 'denied'
    const asked = await LocalNotifications.requestPermissions()
    return asked.display === 'granted' ? 'granted' : 'denied'
  } catch {
    return 'unavailable'
  }
}

/**
 * Schedules the single backup reminder for `atIso` (ISO 8601 UTC).
 * Returns the notification id, or null when nothing was scheduled: web, past
 * time, invalid time, permission not granted, or a plugin failure.
 * Inexact delivery is requested on purpose: a reminder does not justify the
 * "Alarms & reminders" system screen that exact alarms trigger on Android 12+.
 */
export async function scheduleBackupReminder(
  atIso: string,
  content: ReminderContent,
  now: () => number = Date.now,
): Promise<number | null> {
  if (!isNative()) return null
  const at = new Date(atIso)
  if (Number.isNaN(at.getTime()) || at.getTime() <= now()) return null

  const permission = await ensureNotificationPermission()
  if (permission !== 'granted') return null

  try {
    await cancelBackupReminder()
    const result = await LocalNotifications.schedule({
      notifications: [
        {
          id: BACKUP_REMINDER_ID,
          title: content.title,
          body: content.body,
          schedule: { at, allowWhileIdle: false },
          smallIcon: NOTIFICATION_SMALL_ICON,
          isExactNotification: false,
          autoCancel: true,
        },
      ],
    })
    return result.notifications[0]?.id ?? BACKUP_REMINDER_ID
  } catch {
    return null
  }
}

/** Removes a pending backup reminder. Safe to call when none is pending or on web. */
export async function cancelBackupReminder(): Promise<void> {
  if (!isNative()) return
  try {
    await LocalNotifications.cancel({ notifications: [{ id: BACKUP_REMINDER_ID }] })
  } catch {
    // Nothing pending, or the plugin is unavailable: either way there is nothing to cancel.
  }
}
