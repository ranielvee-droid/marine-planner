import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { useAutosave } from '@/data/autosave'
import { haptics } from '@/data/platform/haptics'
import { reportError } from '@/data/platform/errorReporting'
import { authenticateBiometric, clearPin, hasPin, lockStore } from '@/data/security'
import type { Settings } from '@/domain/settings'
import {
  AutosaveIndicator,
  Button,
  InlineNotice,
  ListGroup,
  ListItem,
  SectionHeader,
  Segmented,
  Sheet,
  Skeleton,
  StatusChip,
  toast,
  Toggle,
} from '@/design/components'
import { ICON_SIZES, ICON_STROKE, Info, KeyRound, Trash2 } from '@/design/icons'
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
        <div className="flex items-start justify-between gap-3">
          <p className="text-body text-text-muted">{t('settings.intro')}</p>
          <AutosaveIndicator status={autosave.status} onRetry={() => void autosave.retry()} />
        </div>
      ) : (
        <SectionHeader
          as={headingLevel}
          title={t('settings.title')}
          description={t('settings.intro')}
          action={<AutosaveIndicator status={autosave.status} onRetry={() => void autosave.retry()} />}
        />
      )}
      {autosave.status === 'error' ? <InlineNotice kind="error">{t('settings.saveError')}</InlineNotice> : null}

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
              <ListGroup label={t('settings.pinGroup')}>
                <ListItem
                  leadingIcon={KeyRound}
                  title={t('settings.changePin')}
                  supporting={t('settings.changePinDescription')}
                  trailing={<StatusChip kind="ok" size="sm" label={t('settings.pinSet')} />}
                  chevron
                  onSelect={() => setSheet({ kind: 'change' })}
                  data-testid="security-change-pin"
                />
                <ListItem
                  leadingIcon={Trash2}
                  title={t('settings.removePin')}
                  supporting={t('settings.removePinDescription')}
                  chevron
                  onSelect={() => setSheet({ kind: 'verify', purpose: 'remove' })}
                  data-testid="security-remove-pin"
                />
              </ListGroup>
            ) : (
              <ListGroup label={t('settings.pinGroup')}>
                <ListItem
                  leadingIcon={KeyRound}
                  title={t('settings.setPin')}
                  supporting={t('settings.setPinDescription')}
                  trailing={<StatusChip kind="due" size="sm" label={t('settings.pinMissing')} />}
                  chevron
                  onSelect={() => setSheet({ kind: 'set' })}
                  data-testid="security-set-pin"
                />
              </ListGroup>
            )}
          </div>
          <div className="flex flex-col gap-3">
            <SectionHeader as="h3" title={t('settings.lockGroup')} />
            {pinState === 'loading' ? (
              <div className="flex flex-col gap-2" aria-hidden data-testid="security-loading">
                <Skeleton height={64} />
                <Skeleton height={64} />
                <Skeleton height={64} />
              </div>
            ) : (
              <ListGroup inset={false} label={t('settings.lockGroup')}>
                <li>
                  <Toggle
                    checked={security.appLock}
                    onChange={(checked) => onLockToggle('appLock', checked)}
                    label={t('settings.appLock')}
                    description={needsPin ? undefined : security.appLock ? t('settings.appLockOn') : t('settings.appLockOff')}
                    disabled={!hasAPin}
                  />
                  {needsPin ? <NeedsPinReason text={t('settings.lockNeedsPin')} testId="applock-reason" /> : null}
                </li>
                <li>
                  <Toggle
                    checked={security.meLock}
                    onChange={(checked) => onLockToggle('meLock', checked)}
                    label={t('settings.meLock')}
                    description={needsPin ? undefined : t('settings.meLockDescription')}
                    disabled={!hasAPin}
                  />
                  {needsPin ? <NeedsPinReason text={t('settings.lockNeedsPin')} testId="melock-reason" /> : null}
                </li>
                <li>
                  <Toggle
                    checked={security.biometric && bioAvailable}
                    onChange={(checked) => void onBiometric(checked)}
                    label={t('settings.fingerprint')}
                    description={bioReasonVisible ? undefined : bioDescription}
                    disabled={bioDisabled}
                  />
                  {bioReasonVisible ? <NeedsPinReason text={bioDescription} testId="fingerprint-reason" /> : null}
                </li>
                <li className="flex flex-col gap-3 px-3 py-4">
                  <div>
                    <p id="autolock-label" className="text-body-lg text-text">
                      {t('settings.autoLock')}
                    </p>
                    <p className="text-label text-text-muted">{t('settings.autoLockDescription')}</p>
                  </div>
                  <Segmented
                    label={t('settings.autoLock')}
                    options={autoLockOptions}
                    value={String(security.autoLockMinutes)}
                    onChange={(value) => update({ autoLockMinutes: Number(value) })}
                    fullWidth
                  />
                </li>
              </ListGroup>
            )}
            <div aria-live="polite">{bioMessage ? <InlineNotice kind="warning">{bioMessage}</InlineNotice> : null}</div>
          </div>
        </div>

        {/* Stored data */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <SectionHeader as="h3" title={t('settings.dataGroup')} />
            <ListGroup inset={false} label={t('settings.dataGroup')}>
              <li>
                <Toggle checked={false} onChange={() => undefined} disabled label={t('settings.dbEncryption')} />
                <div className="-mt-1 px-3 pb-3">
                  <StatusChip kind="info" size="sm" label={t('settings.dbEncryptionStatus')} />
                </div>
              </li>
            </ListGroup>
            <InlineNotice kind="info">{t('settings.dbEncryptionNotice')}</InlineNotice>
          </div>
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

/** Why a switch is off limits. Essential, so it is not drawn in the faint disabled colour the Toggle uses. */
function NeedsPinReason({ text, testId }: { text: string; testId: string }) {
  return (
    <p data-testid={testId} className="-mt-2 flex items-start gap-2 px-3 pb-3 text-label text-text-muted">
      <Info aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0" />
      <span>{text}</span>
    </p>
  )
}
