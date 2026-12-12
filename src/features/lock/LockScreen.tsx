import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import type { LockScope } from '@/data/security'
import { Spinner } from '@/design/components'

export interface LockScreenProps {
  scope: LockScope
  /** Called once the user has unlocked; the shell then clears the scope in the lock store. */
  onUnlocked?: () => void
}

/**
 * PLACEHOLDER (app shell). The security module replaces this file with the real PIN / biometric
 * lock screen; keep the props contract. Until then it unlocks at once.
 */
export function LockScreen({ scope, onUnlocked }: LockScreenProps) {
  const { t } = useTranslation()
  useEffect(() => {
    onUnlocked?.()
  }, [onUnlocked])
  return (
    <div data-lock-scope={scope} className="flex min-h-full items-center justify-center p-6">
      <Spinner label={t('shell:lock.placeholder')} />
    </div>
  )
}
