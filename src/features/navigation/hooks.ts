import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { getCurrentAssignment, getFirstPerson } from '@/data/repositories'
import { createNavLogEntry, type NavLogInput } from '@/data/repositories/navLog'
import { toast } from '@/design/components'

import type { NavSettings } from './inputs'
import { logEntryPath } from './model'

/** The navigation settings and a way to remember changes (each write is validated by the settings schema). */
export function useNavSettings(): { nav: NavSettings; remember: (patch: Partial<NavSettings>) => void; zoneOffsetMinutes: number } {
  const { settings, patchSetting } = useSettings()
  const remember = useCallback(
    (patch: Partial<NavSettings>) => {
      patchSetting('navigation', patch).catch((err: unknown) => reportError(err, { source: 'navigation.settings' }))
    },
    [patchSetting],
  )
  return { nav: settings.navigation, remember, zoneOffsetMinutes: settings.time.zoneOffsetMinutes }
}

/** A value that follows `value` after `ms` of quiet (calculations run on input, debounced). */
export function useDebounced<T>(value: T, ms = 150): T {
  const [shown, setShown] = useState(value)
  const first = useRef(true)
  useEffect(() => {
    // The first value shows at once: a screen opened with complete inputs computes on its first frame.
    if (first.current) {
      first.current = false
      setShown(value)
      return
    }
    const timer = setTimeout(() => setShown(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return shown
}

/**
 * Saves a result to the navigation log, for the person and their current contract when they exist (the
 * tools work before onboarding too). Says so with a toast that opens the entry.
 */
export function useSaveToLog(): (input: Omit<NavLogInput, 'personId' | 'assignmentId'>) => Promise<boolean> {
  const db = useDb()
  const navigate = useNavigate()
  const { t } = useTranslation('navigation')
  return useCallback(
    async (input) => {
      try {
        const person = await getFirstPerson(db)
        const assignment = person ? await getCurrentAssignment(db, person.id) : null
        const entry = await createNavLogEntry(db, { ...input, personId: person?.id ?? null, assignmentId: assignment?.id ?? null })
        toast({ message: t('save.saved'), kind: 'success', action: { label: t('save.open'), onAction: () => void navigate(logEntryPath(entry.id)) } })
        return true
      } catch (err) {
        reportError(err, { source: 'navigation.save' })
        toast({ message: t('save.failed'), kind: 'error' })
        return false
      }
    },
    [db, navigate, t],
  )
}
