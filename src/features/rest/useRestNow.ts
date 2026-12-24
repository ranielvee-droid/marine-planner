import { useMemo } from 'react'

import { useSettings } from '@/app/providers'
import { shipDateAt } from '@/domain/jobOrders'
import { addDaysYmd } from '@/domain/ymd'
import { useMinuteClock } from '@/features/home/useClock'

import { REST_LEAD_DAYS, REST_TAIL_DAYS, type RestNow, type RestNowState, planOf, restNow, restNowState } from './model'
import { type RestLoad, useRestData } from './useRestData'

export interface RestNowApi {
  load: RestLoad['state']
  reload: () => void
  /** null until read, or when there is no profile yet. */
  view: { status: RestNow; state: RestNowState; now: number; offsetMinutes: number } | null
}

/** Rest up to this minute, for the places that only show the answer (Home, the Planner's entry). */
export function useRestNow(): RestNowApi {
  const { settings } = useSettings()
  const nowMs = useMinuteClock()
  const now = Math.floor(nowMs / 60_000)
  const offsetMinutes = settings.time.zoneOffsetMinutes
  const today = shipDateAt(nowMs, offsetMinutes)
  const { load, reload } = useRestData(addDaysYmd(today, -REST_LEAD_DAYS) ?? today, addDaysYmd(today, REST_TAIL_DAYS) ?? today)
  const data = load.state === 'ready' && load.data.person ? load.data : null
  const view = useMemo(() => {
    if (!data) return null
    const status = restNow(data.days, now, planOf(data.schedule, offsetMinutes))
    return { status, state: restNowState(status, now), now, offsetMinutes }
  }, [data, now, offsetMinutes])
  return { load: load.state, reload, view }
}
