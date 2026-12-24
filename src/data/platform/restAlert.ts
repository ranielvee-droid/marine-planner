/**
 * The warning before a breach of the rest rules: one local notification, an hour before the first breach that the
 * recorded days and the planned watches lead to in the next 7 days (`domain/restHours.ts` `firstBreachAhead`).
 *
 * - One id of its own (`REST_ALERT_ID`): every pass replaces it, and none is planned when nothing is recorded, when
 *   no breach is ahead, or when the hour before it has already begun (the app shows that itself).
 * - The text gives the time only: no name, ship or watch.
 * - Planned inside the document alerts' serialised pass, like the job order reminders.
 * - A tap opens Rest hours (`restTapPath` in `jobOrderTap.ts`).
 */
import type { Executor } from '@/data/repositories/_shared'
import { getCurrentAssignment } from '@/data/repositories/assignments'
import { getFirstPerson } from '@/data/repositories/persons'
import { listRestDays } from '@/data/repositories/restDays'
import { getWatchScheduleForAssignment } from '@/data/repositories/watchSchedules'
import { shipDateAt } from '@/domain/jobOrders'
import { addDaysYmd } from '@/domain/ymd'
import { REST_LEAD_DAYS, REST_TAIL_DAYS, planOf, restNow, shipClock } from '@/features/rest/model'
import { REST_ALERT_KIND } from './jobOrderTap'

export const REST_ALERT_ID = 7002
/** How long before the breach the warning comes. */
export const REST_ALERT_LEAD_MIN = 60

export type RestAlertTextBuilder = (input: { time: string }) => { title: string; body: string }

export function makeRestAlertText(t: (key: string, options?: Record<string, unknown>) => string): RestAlertTextBuilder {
  return ({ time }) => ({ title: t('rest:notifications.title'), body: t('rest:notifications.body', { time }) })
}

export interface PlannedRestAlert {
  id: number
  at: Date
  title: string
  body: string
  extra: Record<string, string>
}

/** The warning to schedule, or null. */
export async function planRestAlert(db: Executor, settings: { time: { zoneOffsetMinutes: number } }, now: Date, text: RestAlertTextBuilder): Promise<PlannedRestAlert | null> {
  const person = await getFirstPerson(db)
  if (!person) return null
  const offset = settings.time.zoneOffsetMinutes
  const today = shipDateAt(now.getTime(), offset)
  const [days, assignment] = await Promise.all([
    listRestDays(db, person.id, addDaysYmd(today, -REST_LEAD_DAYS) ?? today, addDaysYmd(today, REST_TAIL_DAYS) ?? today),
    getCurrentAssignment(db, person.id),
  ])
  if (days.length === 0) return null
  const schedule = assignment ? await getWatchScheduleForAssignment(db, assignment.id) : null
  const { ahead, started } = restNow(days, Math.floor(now.getTime() / 60_000), planOf(schedule, offset))
  if (!started || !ahead) return null
  const at = new Date((ahead.at - REST_ALERT_LEAD_MIN) * 60_000)
  if (at.getTime() <= now.getTime()) return null
  const { minutes } = shipClock(ahead.at, offset)
  const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  return { id: REST_ALERT_ID, at, ...text({ time }), extra: { kind: REST_ALERT_KIND } }
}
