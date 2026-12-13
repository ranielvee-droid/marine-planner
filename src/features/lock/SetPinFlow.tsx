import { motion } from 'motion/react'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { reportError } from '@/data/platform/errorReporting'
import { authenticateBiometric, PIN_MAX_LENGTH, PIN_MIN_LENGTH, setPin } from '@/data/security'
import { Button, toast } from '@/design/components'
import { useMotionVariants, fade } from '@/design/motion'
import { Fingerprint, ICON_SIZES, ICON_STROKE, KeyRound } from '@/design/icons'

import { biometricErrorKey, useBiometricAvailability } from './biometric'
import { StatusLine, VerifyMessage } from './PinMessage'
import { PinPanel, type PinPanelLayout } from './PinPanel'
import { isWeakPin } from './pinStrength'
import { usePinVerify } from './usePinVerify'

export type SetPinStep = 'current' | 'enter' | 'confirm' | 'biometric'

export interface SetPinResult {
  /** True when the user also turned on fingerprint unlock (it was verified once). */
  biometric: boolean
}

export interface SetPinFlowProps {
  /** `change` asks for the current PIN first. */
  mode?: 'set' | 'change'
  onDone: (result: SetPinResult) => void
  /**
   * Called as soon as the PIN is stored, before the optional fingerprint step. The PIN exists from
   * here on even if the user then dismisses the sheet or leaves the page, so hosts apply their
   * PIN-dependent changes (app lock on, "PIN set") here rather than only in `onDone`.
   */
  onSaved?: () => void
  onCancel: () => void
  /** Offer fingerprint unlock after saving, when the phone has a usable sensor (default true). */
  offerBiometric?: boolean
  layout?: PinPanelLayout
  headingLevel?: 'h1' | 'h2' | 'h3'
}

type Problem = 'tooShort' | 'mismatch' | 'saveFailed' | null

/**
 * Choose a PIN (4-8 digits, with a strength hint) -> enter it again -> saved through pin.ts.
 * Cancel is safe at every step before saving: nothing is written until the confirmation matches.
 * The digits live only in this component's memory; no draft is kept on purpose (a PIN must never
 * reach the database). Reused by onboarding (/onboarding/pin) and by Settings in a Sheet.
 */
export function SetPinFlow({ mode = 'set', onDone, onSaved, onCancel, offerBiometric = true, layout = 'sheet', headingLevel = 'h2' }: SetPinFlowProps) {
  const { t } = useTranslation('lock')
  const availability = useBiometricAvailability()
  const firstStep: SetPinStep = mode === 'change' ? 'current' : 'enter'
  const [step, setStep] = useState<SetPinStep>(firstStep)
  const [pin, setPinState] = useState('')
  // The digits typed so far, read synchronously so two fast key presses never drop one.
  const pinRef = useRef('')
  const setPinValue = (next: string): void => {
    pinRef.current = next
    setPinState(next)
  }
  const first = useRef('')
  const [problem, setProblem] = useState<Problem>(null)
  const [shakeKey, setShakeKey] = useState(0)
  const [saving, setSavingState] = useState(false)
  const savingRef = useRef(false)
  const setSaving = (value: boolean): void => {
    savingRef.current = value
    setSavingState(value)
  }
  const [bioBusy, setBioBusy] = useState(false)
  const [bioMessage, setBioMessage] = useState<string | null>(null)
  const variants = useMotionVariants(fade)

  const current = usePinVerify({ onVerified: () => setStep('enter') })

  const append = (digit: string): void => {
    if (savingRef.current || !/^\d$/.test(digit) || pinRef.current.length >= PIN_MAX_LENGTH) return
    setPinValue(pinRef.current + digit)
    if (problem) setProblem(null)
  }
  const backspace = (): void => {
    if (!savingRef.current) setPinValue(pinRef.current.slice(0, -1))
  }

  const finish = (biometric: boolean): void => onDone({ biometric })

  const submit = async (): Promise<void> => {
    if (savingRef.current) return
    const pin = pinRef.current
    if (pin.length < PIN_MIN_LENGTH) {
      setProblem('tooShort')
      void haptics.warning()
      return
    }
    if (step === 'enter') {
      first.current = pin
      setPinValue('')
      setProblem(null)
      setStep('confirm')
      return
    }
    if (pin !== first.current) {
      first.current = ''
      setPinValue('')
      setProblem('mismatch')
      setShakeKey((key) => key + 1)
      void haptics.error()
      setStep('enter')
      return
    }
    setSaving(true)
    try {
      await setPin(pin)
    } catch (err) {
      reportError(err, { source: 'lock.setPin' })
      setSaving(false)
      setProblem('saveFailed')
      return
    }
    first.current = ''
    setPinValue('')
    setSaving(false)
    onSaved?.()
    void haptics.success()
    toast({ message: t(mode === 'change' ? 'setPin.changed' : 'setPin.saved'), kind: 'success' })
    if (offerBiometric && availability?.available) setStep('biometric')
    else finish(false)
  }

  const enableBiometric = async (): Promise<void> => {
    setBioBusy(true)
    setBioMessage(null)
    const result = await authenticateBiometric({ reason: t('biometric.confirmReason'), title: t('biometric.confirmTitle'), cancelTitle: t('biometric.cancel') })
    setBioBusy(false)
    if (result.ok) {
      void haptics.success()
      toast({ message: t('setPin.biometricEnabled'), kind: 'success' })
      finish(true)
      return
    }
    const key = biometricErrorKey(result)
    if (key) setBioMessage(t(key))
  }

  const Heading = headingLevel
  let body: ReactNode
  if (step === 'biometric') {
    body = (
      <div data-testid="setpin-biometric" className="mx-auto flex w-full max-w-sm flex-col items-center gap-6 text-center">
        <span className="flex size-14 items-center justify-center rounded-pill bg-accent-muted text-accent-text">
          <Fingerprint aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
        </span>
        <div className="flex flex-col gap-2">
          <Heading className="text-headline font-strong text-balance text-text">{t('setPin.biometricTitle')}</Heading>
          <p className="text-body text-text-muted">{t('setPin.biometricBody')}</p>
        </div>
        <div aria-live="polite" className="min-h-6">
          {bioMessage ? <StatusLine kind="info">{bioMessage}</StatusLine> : null}
        </div>
        <div className="flex w-full flex-col gap-2">
          <Button variant="primary" size="lg" fullWidth leadingIcon={Fingerprint} loading={bioBusy} onClick={() => void enableBiometric()}>
            {t('setPin.biometricOn')}
          </Button>
          <Button variant="ghost" fullWidth disabled={bioBusy} onClick={() => finish(false)}>
            {t('setPin.biometricSkip')}
          </Button>
        </div>
      </div>
    )
  } else if (step === 'current') {
    body = (
      <PinPanel
        layout={layout}
        headingLevel={headingLevel}
        mark={<StepMark />}
        title={t('setPin.currentTitle')}
        body={t('setPin.currentBody')}
        pin={current.pin}
        error={current.phase === 'wrong'}
        message={<VerifyMessage phase={current.phase} attemptsLeft={current.attemptsLeft} remainingSeconds={current.remainingSeconds} />}
        shakeKey={current.shakeKey}
        onDigit={current.append}
        onBackspace={current.backspace}
        onSubmit={() => void current.submit()}
        submitLabel={t('setPin.continue')}
        submitting={current.phase === 'checking'}
        disabled={current.phase === 'cooldown'}
        footer={<CancelButton onCancel={onCancel} />}
      />
    )
  } else {
    const confirming = step === 'confirm'
    let message: ReactNode = null
    if (problem === 'tooShort') message = <StatusLine kind="error">{t('setPin.tooShort')}</StatusLine>
    else if (problem === 'mismatch') message = <StatusLine kind="error" testId="setpin-mismatch">{t('setPin.mismatch')}</StatusLine>
    else if (problem === 'saveFailed') message = <StatusLine kind="error">{t('setPin.saveFailed')}</StatusLine>
    else if (!confirming && pin.length >= PIN_MIN_LENGTH)
      message = isWeakPin(pin) ? (
        <StatusLine kind="warning" testId="setpin-weak">
          {t('setPin.weak')}
        </StatusLine>
      ) : (
        <StatusLine kind="ok" testId="setpin-strong">
          {t('setPin.strongEnough')}
        </StatusLine>
      )
    body = (
      <PinPanel
        layout={layout}
        headingLevel={headingLevel}
        mark={<StepMark />}
        title={confirming ? t('setPin.confirmTitle') : t('setPin.enterTitle')}
        body={confirming ? t('setPin.confirmBody') : t('setPin.enterBody')}
        pin={pin}
        error={problem === 'mismatch'}
        message={message}
        shakeKey={shakeKey}
        onDigit={append}
        onBackspace={backspace}
        onSubmit={() => void submit()}
        submitLabel={confirming ? t('setPin.save') : t('setPin.continue')}
        submitting={saving}
        footer={
          <div className="flex w-full flex-col gap-2">
            {confirming ? (
              <Button
                variant="ghost"
                fullWidth
                disabled={saving}
                onClick={() => {
                  first.current = ''
                  setPinValue('')
                  setProblem(null)
                  setStep('enter')
                }}
              >
                {t('setPin.back')}
              </Button>
            ) : null}
            <CancelButton onCancel={onCancel} disabled={saving} />
          </div>
        }
      />
    )
  }

  return (
    <div data-testid="set-pin-flow" data-step={step} className="w-full">
      {/* Each step fades in (no exit wait, so a fast thumb never lands on the previous step). */}
      <motion.div key={step} variants={variants} initial={step === firstStep ? false : 'initial'} animate="animate">
        {body}
      </motion.div>
    </div>
  )
}

function StepMark() {
  return (
    <span className="flex size-14 items-center justify-center rounded-pill bg-accent-muted text-accent-text">
      <KeyRound aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
    </span>
  )
}

function CancelButton({ onCancel, disabled = false }: { onCancel: () => void; disabled?: boolean }) {
  const { t } = useTranslation('common')
  return (
    <Button variant="ghost" fullWidth disabled={disabled} onClick={onCancel} data-testid="setpin-cancel">
      {t('actions.cancel')}
    </Button>
  )
}
