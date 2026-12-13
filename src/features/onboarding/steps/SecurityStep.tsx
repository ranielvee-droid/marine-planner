import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { authenticateBiometric, getBiometricAvailability, hasPin, type BiometricAvailability } from '@/data/security'
import { Button, Card, InlineNotice, SettingRow, Sheet, Skeleton } from '@/design/components'
import { Lock, ShieldCheck, UserRound } from '@/design/icons'
import type { Settings } from '@/domain/settings'
import { SetPinFlow, type SetPinResult } from '@/features/lock/SetPinFlow'

import { FactRow, StepHeader } from '../parts'
import type { StepProps } from '../stepProps'

export type SecurityPinState = 'loading' | 'none' | 'set' | 'error'

export interface SecurityStepProps extends Pick<StepProps, 'headingId'> {
  /** The set-PIN sheet; the flow owns it because "Set a PIN" is the footer's primary action. */
  sheetOpen: boolean
  onSheetOpenChange: (open: boolean) => void
  /** Reports whether a PIN exists, so the footer can offer "Set a PIN" or Next. */
  onPinStateChange?: (state: SecurityPinState) => void
  /** Injected in tests; the real checks by default. */
  checkPin?: () => Promise<boolean>
  checkBiometric?: () => Promise<BiometricAvailability>
}

/**
 * Optional PIN. "Set a PIN" (the footer's primary action, beside "Skip for now") opens the lock module's SetPinFlow in a sheet (the onboarding
 * keeps its own header and progress; see docs/integration-notes/onboarding.md). Security settings
 * are written straight away, because the PIN itself is stored the moment it is confirmed.
 */
export function SecurityStep({ headingId, sheetOpen, onSheetOpenChange, onPinStateChange, checkPin = hasPin, checkBiometric = getBiometricAvailability }: SecurityStepProps) {
  const { t } = useTranslation('onboarding')
  const { settings, patchSetting } = useSettings()
  const security = settings.security
  const [pin, setPinState] = useState<SecurityPinState>('loading')
  const [attempt, setAttempt] = useState(0)
  const setSheetOpen = onSheetOpenChange
  const [availability, setAvailability] = useState<BiometricAvailability | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [bioBusy, setBioBusy] = useState(false)

  useEffect(() => {
    onPinStateChange?.(pin)
  }, [pin, onPinStateChange])

  useEffect(() => {
    let alive = true
    checkPin().then(
      (exists) => alive && setPinState(exists ? 'set' : 'none'),
      (err: unknown) => {
        reportError(err, { source: 'onboarding.hasPin' })
        if (alive) setPinState('error')
      },
    )
    checkBiometric().then(
      (result) => alive && setAvailability(result),
      () => alive && setAvailability({ available: false, code: 'error' }),
    )
    return () => {
      alive = false
    }
  }, [attempt, checkPin, checkBiometric])

  const write = async (patch: Partial<Settings['security']>): Promise<boolean> => {
    try {
      await patchSetting('security', patch)
      setProblem(null)
      return true
    } catch (err) {
      reportError(err, { source: 'onboarding.security' })
      setProblem(t('security.saveFailed'))
      return false
    }
  }

  const onSaved = (): void => {
    setPinState('set')
    void write({ appLock: true })
  }
  const onDone = (result: SetPinResult): void => {
    setSheetOpen(false)
    if (result.biometric) void write({ biometric: true })
  }

  const toggleBiometric = async (on: boolean): Promise<void> => {
    if (!on) {
      await write({ biometric: false })
      return
    }
    setBioBusy(true)
    try {
      const result = await authenticateBiometric({ reason: t('security.biometricReason'), cancelTitle: t('common:actions.cancel') })
      if (result.ok) await write({ biometric: true })
      else if (!result.cancelled) setProblem(t('security.biometricFailed'))
    } finally {
      setBioBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <StepHeader id={headingId} title={t('security.title')} intro={t('security.intro')} />
      <ul className="m-0 flex list-none flex-col p-0">
        <FactRow icon={Lock} title={t('security.appLockTitle')} body={t('security.appLockBody')} />
        <FactRow icon={UserRound} title={t('security.meLockTitle')} body={t('security.meLockBody')} />
        <FactRow icon={ShieldCheck} title={t('security.pinPrivate')} />
      </ul>

      {pin === 'loading' ? (
        <Skeleton height={20} width={280} />
      ) : pin === 'error' ? (
        <InlineNotice
          kind="error"
          title={t('security.pinCheckFailed')}
          action={
            <Button variant="ghost" onClick={() => setAttempt((n) => n + 1)}>
              {t('actions.retry')}
            </Button>
          }
        />
      ) : pin === 'none' ? (
        // "Set a PIN" and "Skip for now" are the footer's actions (one place for moving on).
        <p className="text-label text-text-muted">{t('security.later')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <InlineNotice kind="success">{t('security.pinSet')}</InlineNotice>
          <Card padding="none">
            <SettingRow
              title={t('security.appLockToggle')}
              description={t('security.appLockToggleDescription')}
              toggle={{ checked: security.appLock, onChange: (appLock) => void write({ appLock }) }}
            />
            <SettingRow
              title={t('security.meLockToggle')}
              description={t('security.meLockToggleDescription')}
              toggle={{ checked: security.meLock, onChange: (meLock) => void write({ meLock }) }}
            />
            {availability?.available ? (
              <SettingRow
                title={t('security.biometricToggle')}
                description={t('security.biometricToggleDescription')}
                toggle={{ checked: security.biometric, onChange: (on) => void toggleBiometric(on) }}
                disabled={bioBusy}
              />
            ) : null}
          </Card>
        </div>
      )}

      {problem ? <InlineNotice kind="error">{problem}</InlineNotice> : null}

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title={t('lock:setPin.title')}>
        {sheetOpen ? (
          <SetPinFlow
            mode="set"
            headingLevel="h3"
            offerBiometric={availability?.available === true}
            onSaved={onSaved}
            onDone={onDone}
            onCancel={() => setSheetOpen(false)}
          />
        ) : null}
      </Sheet>
    </div>
  )
}
