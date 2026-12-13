import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { useAutosave } from '@/data/autosave'
import { haptics } from '@/data/platform/haptics'
import { reportError } from '@/data/platform/errorReporting'
import { authenticateBiometric, clearPin, hasPin, lockStore } from '@/data/security'
import type { Settings } from '@/domain/settings'
import { Button, Card, InlineNotice, SectionHeader, Segmented, SettingRow, Sheet, Skeleton, StatusChip, Tag, toast } from '@/design/components'
import { Fingerprint, HardDrive, ICON_STROKE, Info, KeyRound, Lock, RotateCcw, Trash2, UserRound } from '@/design/icons'
import { biometricErrorKey, biometricUnavailableKey, useBiometricAvailability } from '@/features/lock/biometric'
import { SetPinFlow, type SetPinResult } from '@/features/lock/SetPinFlow'
import { VerifyPinSheet } from '@/features/lock/VerifyPinSheet'

type Security = Settings['security']
type PinState = 'loading' | 'set' | 'none' | 'error'
type LockKey = 'appLock' | 'meLock'

type SheetState =
  | { kind: 'set' }
  | { kind: 'change' }
  | { kind: 'verify'; purpose: 'appLockOff' | 'meLockOff' | 'remove' }
  | null

/** Auto-lock choices in minutes (0 = as soon as the app leaves the screen). */
const AUTO_LOCK_CHOICES = [0, 1, 5, 15] as const

export interface SecuritySettingsSectionProps {
  /** Level of the section heading (h2 on its own page, h3 inside a larger settings screen). */
  headingLevel?: 'h2' | 'h3'
  /** Hide the "Security" heading where the app bar already shows it (its own page). */
  hideTitle?: boolean
}

/**
 * Settings → Security: app lock, Me lock, fingerprint, auto-lock delay, PIN set / change / remove
 * and the (not yet verified) database encryption row. Every change is written to the `security`
 * setting through useAutosave; the PIN itself goes through pin.ts (Preferences, never the DB).
 * Render it bare (no Card around it): its groups are surfaces already.
 */
export default function SecuritySettingsSection({ headingLevel = 'h2', hideTitle = false }: SecuritySettingsSectionProps) {
  const { t } = useTranslation('lock')
  const { settings, patchSetting } = useSettings()
  const [security, setSecurity] = useState<Security>(settings.security)
  const [pinState, setPinState] = useState<PinState>('loading')
  const [pinAttempt, setPinAttempt] = useState(0)
  const [sheet, setSheet] = useState<SheetState>(null)
  const [bioBusy, setBioBusy] = useState(false)
  const [bioMessage, setBioMessage] = useState<string | null>(null)
  const availability = useBiometricAvailability()

  const save = useCallback(async (value: Security) => {
    await patchSetting('security', value)
  }, [patchSetting])
  const autosave = useAutosave({ value: security, save, delay: 0 })

  useEffect(() => {
    let alive = true
    hasPin().then(
      (exists) => {
        if (alive) setPinState(exists ? 'set' : 'none')
      },
      (err: unknown) => {
        reportError(err, { source: 'settings.security.hasPin' })
        if (alive) setPinState('error')
      },
    )
    return () => {
      alive = false
    }
  }, [pinAttempt])

  const update = (patch: Partial<Security>): void => setSecurity((prev) => ({ ...prev, ...patch }))
  const closeSheet = (): void => setSheet(null)

  const onLockToggle = (key: LockKey, checked: boolean): void => {
    if (checked) {
      if (pinState === 'set') update({ [key]: true })
    } else {
      setSheet({ kind: 'verify', purpose: key === 'appLock' ? 'appLockOff' : 'meLockOff' })
    }
  }

  // The PIN is stored: from here on it exists even if the sheet is dismissed at the fingerprint step.
  const onPinSaved = (): void => setPinState('set')

  const onPinSet = (result: SetPinResult): void => {
    if (result.biometric) update({ biometric: true })
    closeSheet()
  }

  const onVerified = (purpose: 'appLockOff' | 'meLockOff' | 'remove'): void => {
    closeSheet()
    if (purpose === 'appLockOff') update({ appLock: false })
    else if (purpose === 'meLockOff') update({ meLock: false })
    else void removePin()
  }

  const removePin = async (): Promise<void> => {
    try {
      await clearPin()
    } catch (err) {
      reportError(err, { source: 'settings.security.clearPin' })
      toast({ message: t('settings.saveError'), kind: 'error' })
      return
    }
    setPinState('none')
    update({ appLock: false, meLock: false, biometric: false })
    lockStore.getState().unlockAll()
    void haptics.success()
    toast({ message: t('settings.pinRemoved'), kind: 'success' })
  }

  const onBiometric = async (checked: boolean): Promise<void> => {
    setBioMessage(null)
    if (!checked) {
      update({ biometric: false })
      return
    }
    setBioBusy(true)
    const result = await authenticateBiometric({ reason: t('biometric.confirmReason'), title: t('biometric.confirmTitle'), cancelTitle: t('biometric.cancel') })
    setBioBusy(false)
    if (result.ok) {
      void haptics.success()
      update({ biometric: true })
      return
    }
    const key = biometricErrorKey(result)
    if (key) setBioMessage(t(key))
  }

  const hasAPin = pinState === 'set'
  // Without a PIN nothing could unlock a lock: the switches wait, with the reason in words.
  const needsPin = pinState === 'none'
  const bioAvailable = availability?.available === true
  const bioDisabled = !hasAPin || !bioAvailable || bioBusy
  const bioDescription =
    availability === null
      ? t('settings.fingerprintChecking')
      : !bioAvailable
        ? t(biometricUnavailableKey(availability))
        : !hasAPin
          ? t('settings.fingerprintNeedsPin')
          : t('settings.fingerprintDescription')

  // Explanations of why the toggle is off limits (not the transient "Checking…" or a busy prompt).
  const bioReasonVisible = availability !== null && (!bioAvailable || !hasAPin)

  const autoLockOptions = AUTO_LOCK_CHOICES.map((minutes) => ({
    value: String(minutes),
    label: minutes === 0 ? t('settings.autoLockImmediately') : t('settings.autoLockMinutes', { count: minutes }),
  }))

  const verifyTitle =
    sheet?.kind === 'verify'
      ? t(sheet.purpose === 'appLockOff' ? 'verify.turnOffAppLock' : sheet.purpose === 'meLockOff' ? 'verify.turnOffMeLock' : 'verify.removePin')
      : ''

  return (
    <section data-testid="security-settings" aria-label={t('settings.title')} className="@container flex flex-col gap-6">
      {hideTitle ? (
        <p className="max-w-[68ch] text-body text-text-muted">{t('settings.intro')}</p>
      ) : (
        <SectionHeader as={headingLevel} title={t('settings.title')} description={t('settings.intro')} />
      )}
      {/* The switches are the state: only a failed save is shown, with Retry. */}
      {autosave.status === 'error' ? (
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={() => void autosave.retry()}>
              {t('common:actions.retry')}
            </Button>
          }
        >
          {t('settings.saveError')}
        </InlineNotice>
      ) : null}

      <div className="grid grid-cols-1 gap-6 @3xl:grid-cols-2 @3xl:items-start">
        {/* PIN first (every lock needs it), then the locks */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <SectionHeader as="h3" title={t('settings.pinGroup')} description={t('settings.deviceOnly')} />
            {pinState === 'error' ? (
              <InlineNotice
                kind="error"
                title={t('settings.loadError')}
                action={
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setPinState('loading')
                      setPinAttempt((n) => n + 1)
                    }}
                  >
                    {t('common:actions.retry')}
                  </Button>
                }
              />
            ) : pinState === 'loading' ? (
              <Skeleton height={72} aria-hidden />
            ) : hasAPin ? (
              <Card padding="none">
                <SettingRow
                  icon={KeyRound}
                  title={t('settings.changePin')}
                  description={t('settings.changePinDescription')}
                  value={<Tag size="sm" icon={KeyRound} label={t('settings.pinSet')} />}
                  onSelect={() => setSheet({ kind: 'change' })}
                  data-testid="security-change-pin"
                />
                <SettingRow
                  icon={Trash2}
                  title={t('settings.removePin')}
                  description={t('settings.removePinDescription')}
                  onSelect={() => setSheet({ kind: 'verify', purpose: 'remove' })}
                  data-testid="security-remove-pin"
                />
              </Card>
            ) : (
              <Card padding="none">
                <SettingRow
                  icon={KeyRound}
                  title={t('settings.setPin')}
                  description={t('settings.setPinDescription')}
                  // A configuration fact, not a due date: a neutral tag (never the amber Due placard).
                  value={<Tag size="sm" icon={KeyRound} label={t('settings.pinMissing')} />}
                  onSelect={() => setSheet({ kind: 'set' })}
                  data-testid="security-set-pin"
                />
              </Card>
            )}
          </div>
          <div className="flex flex-col gap-3">
            <SectionHeader as="h3" title={t('settings.lockGroup')} />
            {pinState === 'loading' ? (
              <div className="flex flex-col gap-2" aria-hidden data-testid="security-loading">
                <Skeleton height={72} />
                <Skeleton height={72} />
                <Skeleton height={72} />
              </div>
            ) : (
              <>
                <Card padding="none" role="group" aria-label={t('settings.lockGroup')}>
                  <SettingRow
                    icon={Lock}
                    title={t('settings.appLock')}
                    description={needsPin ? <NeedsPinReason text={t('settings.lockNeedsPin')} testId="applock-reason" /> : security.appLock ? t('settings.appLockOn') : t('settings.appLockOff')}
                    toggle={{ checked: security.appLock, onChange: (checked) => onLockToggle('appLock', checked) }}
                    disabled={!hasAPin}
                  />
                  <SettingRow
                    icon={UserRound}
                    title={t('settings.meLock')}
                    description={needsPin ? <NeedsPinReason text={t('settings.lockNeedsPin')} testId="melock-reason" /> : t('settings.meLockDescription')}
                    toggle={{ checked: security.meLock, onChange: (checked) => onLockToggle('meLock', checked) }}
                    disabled={!hasAPin}
                  />
                  <SettingRow
                    icon={Fingerprint}
                    title={t('settings.fingerprint')}
                    description={bioReasonVisible ? <NeedsPinReason text={bioDescription} testId="fingerprint-reason" /> : bioDescription}
                    toggle={{ checked: security.biometric && bioAvailable, onChange: (checked) => void onBiometric(checked) }}
                    disabled={bioDisabled}
                  />
                  {/* Same card: the delay belongs to the locks above it (a radio list when the four choices do not fit one row). */}
                  <div className="flex flex-col gap-3 border-t border-divider px-4 py-4 medium:px-5" data-testid="security-autolock">
                    <div>
                      <p id="autolock-label" className="text-body-lg text-text">
                        {t('settings.autoLock')}
                      </p>
                      <p className="mt-0.5 text-label text-text-muted">{t('settings.autoLockDescription')}</p>
                    </div>
                    <Segmented
                      label={t('settings.autoLock')}
                      options={autoLockOptions}
                      value={String(security.autoLockMinutes)}
                      onChange={(value) => update({ autoLockMinutes: Number(value) })}
                      fullWidth
                    />
                  </div>
                </Card>
              </>
            )}
            <div aria-live="polite">{bioMessage ? <InlineNotice kind="warning">{bioMessage}</InlineNotice> : null}</div>
          </div>
        </div>

        {/* Stored data */}
        <div className="flex flex-col gap-3">
          <SectionHeader as="h3" title={t('settings.dataGroup')} />
          <Card padding="none" role="group" aria-label={t('settings.dataGroup')}>
            <SettingRow
              icon={HardDrive}
              title={t('settings.dbEncryption')}
              description={
                <span className="mt-1 flex">
                  <StatusChip kind="info" size="sm" label={t('settings.dbEncryptionStatus')} />
                </span>
              }
              toggle={{ checked: false, onChange: () => undefined }}
              disabled
            />
          </Card>
          <InlineNotice kind="info">{t('settings.dbEncryptionNotice')}</InlineNotice>
        </div>
      </div>

      <Sheet open={sheet?.kind === 'set' || sheet?.kind === 'change'} onClose={closeSheet} title={sheet?.kind === 'change' ? t('setPin.changeTitle') : t('setPin.title')}>
        {sheet?.kind === 'set' ? (
          <SetPinFlow
            mode="set"
            headingLevel="h3"
            offerBiometric={!security.biometric}
            onSaved={onPinSaved}
            onDone={onPinSet}
            onCancel={closeSheet}
          />
        ) : sheet?.kind === 'change' ? (
          <SetPinFlow mode="change" headingLevel="h3" offerBiometric={false} onDone={closeSheet} onCancel={closeSheet} />
        ) : null}
      </Sheet>
      <VerifyPinSheet
        open={sheet?.kind === 'verify'}
        title={verifyTitle}
        body={sheet?.kind === 'verify' && sheet.purpose === 'remove' ? t('verify.removeBody') : undefined}
        onVerified={() => {
          if (sheet?.kind === 'verify') onVerified(sheet.purpose)
        }}
        onClose={closeSheet}
      />
    </section>
  )
}

/**
 * Why a switch is off limits, as the row's supporting line. Essential, so it keeps `text-muted`
 * instead of the faint disabled colour the rest of a disabled row takes.
 */
function NeedsPinReason({ text, testId }: { text: string; testId: string }) {
  return (
    <span data-testid={testId} className="flex items-start gap-1.5 text-text-muted">
      <Info aria-hidden size={16} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0" />
      <span>{text}</span>
    </span>
  )
}
