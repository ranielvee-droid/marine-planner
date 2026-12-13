import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '@/app/AppMark'
import { useSettings } from '@/app/providers'
import { haptics } from '@/data/platform/haptics'
import { authenticateBiometric, hasPin, type LockScope, lockStore } from '@/data/security'
import { IconButton, ThemeSwitcher } from '@/design/components'
import { Fingerprint, ICON_SIZES, ICON_STROKE, Lock } from '@/design/icons'
import { useWindowClass } from '@/lib/layout'

import { biometricErrorKey, showBiometricButton, useBiometricAvailability } from './biometric'
import { StatusLine, VerifyMessage } from './PinMessage'
import { PinPanel } from './PinPanel'
import { lockGuard } from './guard'
import { usePinVerify } from './usePinVerify'

export interface LockScreenProps {
  scope: LockScope
  /** Called once the user has unlocked (after `lockStore.unlock(scope)`). */
  onUnlocked?: () => void
}

/**
 * The PIN / fingerprint lock. `app`: full screen over everything (LockGate), with the app mark and
 * the theme control (Night red must stay one tap away on a dark bridge). `me`: an inline panel in
 * the Me tab's content area (MeGate). Unlocking clears the scope in the lock store, then calls
 * `onUnlocked`.
 */
export function LockScreen({ scope, onUnlocked }: LockScreenProps) {
  const { t } = useTranslation('lock')
  const { settings } = useSettings()
  const windowClass = useWindowClass()
  const availability = useBiometricAvailability()
  const biometricOn = showBiometricButton(availability, settings.security.biometric)
  const [bioBusy, setBioBusy] = useState(false)
  const [bioMessage, setBioMessage] = useState<string | null>(null)
  const autoPrompted = useRef(false)
  // A lock with no stored PIN (cleared or unreadable record) can never be opened here: say so.
  const [noPin, setNoPin] = useState(false)
  useEffect(() => {
    let alive = true
    hasPin().then(
      (exists) => {
        if (alive) setNoPin(!exists)
      },
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [])

  const unlock = useCallback(() => {
    lockStore.getState().unlock(scope)
    onUnlocked?.()
  }, [scope, onUnlocked])

  const entry = usePinVerify({ onVerified: unlock })

  const runBiometric = useCallback(async () => {
    setBioBusy(true)
    setBioMessage(null)
    const result = await authenticateBiometric({ reason: t('biometric.reason'), title: t('biometric.title'), cancelTitle: t('biometric.cancel') })
    setBioBusy(false)
    if (result.ok) {
      // The fingerprint proved it is the owner: clear the shared PIN attempt count and cool-down.
      lockGuard().reset()
      void haptics.success()
      unlock()
      return
    }
    const key = biometricErrorKey(result)
    if (key) {
      void haptics.error()
      setBioMessage(t(key))
    }
  }, [t, unlock])

  // The app lock offers the fingerprint prompt once on its own, as Android apps do; the PIN pad stays underneath.
  useEffect(() => {
    if (scope !== 'app' || !biometricOn || autoPrompted.current) return
    autoPrompted.current = true
    void runBiometric()
  }, [scope, biometricOn, runBiometric])

  const cooling = entry.phase === 'cooldown'
  const message =
    entry.phase !== 'idle' ? (
      <VerifyMessage phase={entry.phase} attemptsLeft={entry.attemptsLeft} remainingSeconds={entry.remainingSeconds} />
    ) : bioMessage ? (
      <StatusLine kind="info">{bioMessage}</StatusLine>
    ) : noPin ? (
      <StatusLine kind="warning" testId="lock-no-pin">
        {t('screen.noPin')}
      </StatusLine>
    ) : null

  const biometricKey = biometricOn ? (
    <IconButton icon={Fingerprint} label={t('biometric.use')} variant="tonal" size="lg" disabled={bioBusy} onClick={() => void runBiometric()} data-testid="lock-biometric" />
  ) : null

  const panel = (
    <PinPanel
      data-testid={`lock-panel-${scope}`}
      layout={scope === 'app' ? 'screen' : 'inline'}
      headingLevel={scope === 'app' ? 'h1' : 'h2'}
      mark={
        scope === 'app' ? (
          <AppMark size={56} />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-pill bg-accent-muted text-accent-text">
            <Lock aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
          </span>
        )
      }
      title={scope === 'app' ? t('screen.title') : t('screen.meTitle')}
      body={scope === 'app' ? t('screen.body') : t('screen.meBody')}
      pin={entry.pin}
      error={entry.phase === 'wrong'}
      message={message}
      shakeKey={entry.shakeKey}
      onDigit={entry.append}
      onBackspace={entry.backspace}
      onSubmit={() => void entry.submit()}
      submitLabel={t('screen.unlock')}
      submitting={entry.phase === 'checking'}
      disabled={cooling}
      biometric={biometricKey}
      aside={
        scope === 'app' ? (
          <div className="hidden landscape:[@media(max-height:640px)]:block">
            <ThemeSwitcher />
          </div>
        ) : null
      }
    />
  )

  if (scope === 'me') {
    return (
      <section data-testid="lock-screen" data-lock-scope="me" aria-label={t('screen.meTitle')} className="flex min-h-full items-center justify-center px-4 py-6 medium:px-6 landscape:[@media(max-height:640px)]:py-2">
        {panel}
      </section>
    )
  }

  return (
    <div data-testid="lock-screen" data-lock-scope="app" className="flex min-h-full flex-col px-4 py-3 medium:px-6">
      <div className="flex min-h-14 items-center justify-end landscape:[@media(max-height:640px)]:hidden">
        <ThemeSwitcher iconOnly={windowClass === 'compact'} />
      </div>
      <div className="flex flex-1 items-center justify-center py-4 landscape:[@media(max-height:640px)]:py-1">{panel}</div>
    </div>
  )
}
