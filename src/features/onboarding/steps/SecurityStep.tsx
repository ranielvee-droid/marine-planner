import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { authenticateBiometric, getBiometricAvailability, hasPin, type BiometricAvailability } from '@/data/security'
import { Button, InlineNotice, Sheet, Skeleton, Toggle } from '@/design/components'
import { KeyRound, Lock, ShieldCheck, UserRound } from '@/design/icons'
import type { Settings } from '@/domain/settings'
import { SetPinFlow, type SetPinResult } from '@/features/lock/SetPinFlow'

import { FactRow, StepHeader } from '../parts'
import type { StepProps } from '../stepProps'

type PinState = 'loading' | 'none' | 'set' | 'error'

export interface SecurityStepProps extends Pick<StepProps, 'headingId'> {
  /** Injected in tests; the real checks by default. */
  checkPin?: () => Promise<boolean>
  checkBiometric?: () => Promise<BiometricAvailability>
}

/**
 * Optional PIN. "Set up a PIN" opens the lock module's SetPinFlow in a sheet (the onboarding
 * keeps its own header and progress; see docs/integration-notes/onboarding.md). Security settings
 * are written straight away, because the PIN itself is stored the moment it is confirmed.
 */
export function SecurityStep({ headingId, checkPin = hasPin, checkBiometric = getBiometricAvailability }: SecurityStepProps) {
  const { t } = useTranslation('onboarding')
  const { settings, patchSetting } = useSettings()
  const security = settings.security
  const [pin, setPinState] = useState<PinState>('loading')
  const [attempt, setAttempt] = useState(0)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [availability, setAvailability] = useState<BiometricAvailability | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [bioBusy, setBioBusy] = useState(false)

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
        <Skeleton height={48} width={200} />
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
        <div className="flex flex-col items-start gap-3">
          {/* Primary here; moving on without a PIN is the quiet "Skip for now" in the footer. */}
          <Button size="lg" leadingIcon={KeyRound} onClick={() => setSheetOpen(true)} data-testid="onboarding-set-pin">
            {t('security.setUp')}
          </Button>
          <p className="text-label text-text-muted">{t('security.later')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <InlineNotice kind="success">{t('security.pinSet')}</InlineNotice>
          <div className="flex flex-col rounded-card border border-border bg-surface p-1 shadow-(--shadow-1)">
            <Toggle
              label={t('security.appLockToggle')}
              description={t('security.appLockToggleDescription')}
              checked={security.appLock}
              onChange={(appLock) => void write({ appLock })}
            />
            <Toggle
              label={t('security.meLockToggle')}
              description={t('security.meLockToggleDescription')}
              checked={security.meLock}
              onChange={(meLock) => void write({ meLock })}
            />
            {availability?.available ? (
              <Toggle
                label={t('security.biometricToggle')}
                description={t('security.biometricToggleDescription')}
                checked={security.biometric}
                disabled={bioBusy}
                onChange={(on) => void toggleBiometric(on)}
              />
            ) : null}
          </div>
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
