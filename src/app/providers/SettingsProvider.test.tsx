import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/data/platform/alertsRescheduler', async (importOriginal) => {
  const real = await importOriginal<typeof AlertsRescheduler>()
  return { ...real, requestAlertsReschedule: vi.fn() }
})

import type { SqlJsDatabase } from '@/data/db/sqljs'
import type * as AlertsRescheduler from '@/data/platform/alertsRescheduler'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { getAllSettings } from '@/data/repositories/settings'
import { initI18n } from '@/i18n'
import { makeTestDb } from '@/test/utils'
import { DbProvider } from './DbProvider'
import { SettingsProvider, useSettings } from './SettingsProvider'

let db: SqlJsDatabase

beforeEach(async () => {
  vi.mocked(requestAlertsReschedule).mockClear()
  await initI18n('en')
  db = await makeTestDb()
})
afterEach(async () => {
  cleanup()
  await db.close()
})

async function renderSettings() {
  const initial = await getAllSettings(db)
  const wrapper = ({ children }: { children: ReactNode }) => (
    <DbProvider db={db}>
      <SettingsProvider initial={initial}>{children}</SettingsProvider>
    </DbProvider>
  )
  return renderHook(() => useSettings(), { wrapper })
}

describe('SettingsProvider: expiry alerts follow the settings (R2-03)', () => {
  it('re-plans the alerts when alerts, time or certificates change, through set and patch', async () => {
    const { result } = await renderSettings()
    await act(async () => {
      await result.current.setSetting('alerts', { monthsBefore: [3], onDay: true })
    })
    await act(async () => {
      await result.current.patchSetting('time', { zoneOffsetMinutes: 480 })
    })
    await act(async () => {
      await result.current.patchSetting('certificates', { notifyHour: 7 })
    })
    expect(vi.mocked(requestAlertsReschedule).mock.calls.map((c) => c[0])).toEqual([db, db, db])
    expect(result.current.settings.certificates.notifyHour).toBe(7)
  })

  it('leaves the alerts alone for other settings and for failed writes', async () => {
    const { result } = await renderSettings()
    await act(async () => {
      await result.current.patchSetting('units', { distance: 'nm' })
      await result.current.setSetting('haptics', false)
    })
    await act(async () => {
      // Invalid: zod rejects it before anything is stored.
      await expect(result.current.patchSetting('certificates', { notifyHour: 99 })).rejects.toThrow()
    })
    expect(requestAlertsReschedule).not.toHaveBeenCalled()
  })

  it('an injected hook replaces the default trigger', async () => {
    const onAlertSettingsChange = vi.fn()
    const initial = await getAllSettings(db)
    const wrapper = ({ children }: { children: ReactNode }) => (
      <DbProvider db={db}>
        <SettingsProvider initial={initial} onAlertSettingsChange={onAlertSettingsChange}>
          {children}
        </SettingsProvider>
      </DbProvider>
    )
    const { result } = renderHook(() => useSettings(), { wrapper })
    await act(async () => {
      await result.current.patchSetting('time', { zoneOffsetMinutes: -60 })
    })
    expect(onAlertSettingsChange).toHaveBeenCalledWith('time')
    expect(requestAlertsReschedule).not.toHaveBeenCalled()
  })
})
