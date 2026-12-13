import { App } from '@capacitor/app'
import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { isNative } from '@/data/platform/capacitor'
import { lockStore } from '@/data/security'
import { reportWarning } from '@/data/platform/errorReporting'
import { closeTopOverlay } from '@/design/components'

import { decideBack, readHistoryIndex, runBack } from './backLogic'

/**
 * Android system Back -> overlays first, then the router (DESIGN.md §9). Renders nothing.
 * Web has no hardware Back event; the browser's own Back works through the router.
 */
export function BackHandler({ native = isNative() }: { native?: boolean }) {
  const navigate = useNavigate()
  const location = useLocation()
  const pathRef = useRef(location.pathname)
  useEffect(() => {
    pathRef.current = location.pathname
  }, [location.pathname])

  useEffect(() => {
    if (!native) return
    let removed = false
    let remove: (() => void) | null = null
    App.addListener('backButton', () => {
      const decision = decideBack({
        pathname: pathRef.current,
        historyIndex: readHistoryIndex(),
        closeTopOverlay,
        appLocked: lockStore.getState().locked.app,
      })
      runBack(decision, {
        navigate: (to, options) => void (typeof to === 'number' ? navigate(to) : navigate(to, options)),
        minimize: () => void App.minimizeApp().catch((err: unknown) => reportWarning(err, { source: 'shell.back' })),
      })
    })
      .then((handle) => {
        if (removed) void handle.remove()
        else remove = () => void handle.remove()
      })
      .catch((err: unknown) => reportWarning(err, { source: 'shell.back' }))
    return () => {
      removed = true
      remove?.()
    }
  }, [native, navigate])

  return null
}
