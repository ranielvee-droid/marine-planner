import { motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'

import { useDb, useSettings } from '@/app/providers'
import { saveDraft, useAutosave } from '@/data/autosave'
import { haptics } from '@/data/platform/haptics'
import { reportError } from '@/data/platform/errorReporting'
import { AutosaveIndicator, Button, Card, InlineNotice, KeyValue, PageContainer, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { Check, KeyRound } from '@/design/icons'
import { transitions, useReducedMotion } from '@/design/motion'
import { isValidYmd } from '@/domain/ymd'
import { formatYmd } from '@/lib/dates'
import { useWindowClass } from '@/lib/layout'

import { AlreadyOnboardedError, finishOnboarding, OnboardingIncompleteError } from './finish'
import {
  DRAFT_KEY,
  SHIP_TYPES,
  STEPS,
  hasErrors,
  isStepId,
  onboardingPath,
  plannedSignOff,
  stepAt,
  stepIndex,
  validateStep,
  type OnboardingDraft,
  type StepId,
} from './model'
import { OnboardingFrame, WelcomeArt } from './OnboardingFrame'
import type { StepProps } from './stepProps'
import { StepDots, StepsList } from './StepsList'
import { BackupStep } from './steps/BackupStep'
import { ContractStep } from './steps/ContractStep'
import { ProfileStep } from './steps/ProfileStep'
import { SecurityStep, type SecurityPinState } from './steps/SecurityStep'
import { ShipStep } from './steps/ShipStep'
import { TemplatesStep } from './steps/TemplatesStep'
import { WatchStep } from './steps/WatchStep'
import { WelcomeStep } from './steps/WelcomeStep'
import { WatchStrip } from './WatchStrip'

/** Router state on step navigations: where the user came from, so Back can pop history. */
interface StepNavState {
  from?: StepId
}

export interface OnboardingFlowProps {
  initialDraft: OnboardingDraft
  /** A saved draft was found (relaunch): history is rebuilt up to the saved step. */
  resumed?: boolean
  /** Screenshot preview: every step opens directly, Finish writes nothing. */
  preview?: boolean
}

export function OnboardingFlow({ initialDraft, resumed = false, preview = false }: OnboardingFlowProps) {
  const { t, i18n } = useTranslation('onboarding')
  const db = useDb()
  const { setSetting, patchSetting } = useSettings()
  const navigate = useNavigate()
  const location = useLocation()
  const params = useParams()
  const windowClass = useWindowClass()
  const compact = windowClass === 'compact'
  // Large windows (tablet portrait 1232, landscape) have room beside the form column for a live
  // summary of the answers so far (polish review #1); smaller ones keep the single column.
  const wide = windowClass === 'large'
  const reduced = useReducedMotion()
  const headingId = useId()
  const mainRef = useRef<HTMLElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const [draft, setDraft] = useState<OnboardingDraft>(initialDraft)
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set())
  const [attempted, setAttempted] = useState<ReadonlySet<StepId>>(new Set())
  const [finishing, setFinishing] = useState(false)
  const [finishFailed, setFinishFailed] = useState(false)
  const [pinSheetOpen, setPinSheetOpen] = useState(false)
  const [securityPin, setSecurityPin] = useState<SecurityPinState>('loading')
  const finishedRef = useRef(false)
  // Synchronous guard: two submits in one frame (double tap, Enter + click) must not both finish.
  const finishingRef = useRef(false)

  const save = useCallback(
    async (value: OnboardingDraft): Promise<void> => {
      // After Finish the draft is cleared in the same transaction; a late flush must not bring it back.
      if (finishedRef.current) return
      await saveDraft(db, DRAFT_KEY, value)
    },
    [db],
  )
  const autosave = useAutosave({ value: draft, save })
  const { flush: flushAutosave } = autosave
  // "Saved" is about answers: a step change also writes the draft, but that is not something the
  // officer typed, so the header stays quiet until an answer differs from what the flow opened with.
  // (The indicator's own `showOnlyAfterChange` latches on a rendered "saving", which a fast local
  // save can skip in one batched render; this latch reads the answers themselves.)
  const answersAtOpen = useRef(answersKey(initialDraft))
  const [answered, setAnswered] = useState(false)
  if (!answered && answersKey(draft) !== answersAtOpen.current) setAnswered(true)
  // A step change is a commit point: save it now instead of after the debounce, so an app kill or
  // reload right after Next/Back still resumes on the step the user saw (and keeps what was typed).
  useEffect(() => {
    void flushAutosave()
  }, [draft.step, draft.furthest, flushAutosave])
  const update = useCallback((fn: (d: OnboardingDraft) => OnboardingDraft) => setDraft(fn), [])

  // ---- Route <-> step ------------------------------------------------------------------------

  // Bare `/onboarding` is the welcome step once the flow is open (or when nothing was saved yet);
  // on landing with a saved draft it means "resume where I was".
  const [landed, setLanded] = useState(false)
  const routeStep: StepId | null = isStepId(params.step) ? params.step : params.step === undefined && (landed || draft.step === 'welcome') ? 'welcome' : null
  const allowed = routeStep !== null && (preview || stepIndex(routeStep) <= draft.furthest)
  const step: StepId = allowed && routeStep ? routeStep : draft.step
  const index = stepIndex(step)
  const restoring = useRef(false)

  // `/onboarding`, an unknown step or one not reached yet: go to the saved step. On a relaunch the
  // steps before it are pushed first, so Back (in-app or Android) walks back through them.
  useEffect(() => {
    if (allowed || restoring.current) return
    restoring.current = true
    const target = routeStep && !preview ? stepAt(draft.furthest) : draft.step
    const run = async (): Promise<void> => {
      const targetIndex = stepIndex(target)
      if (resumed && targetIndex > 0 && routeStep === null) {
        await navigate(onboardingPath('welcome'), { replace: true })
        for (let i = 1; i <= targetIndex; i++) await navigate(onboardingPath(stepAt(i)), { state: { from: stepAt(i - 1) } satisfies StepNavState })
      } else {
        await navigate(onboardingPath(target), { replace: true })
      }
    }
    run()
      .catch((err: unknown) => reportError(err, { source: 'onboarding.restore' }))
      .finally(() => {
        restoring.current = false
      })
  }, [allowed, routeStep, draft.furthest, draft.step, resumed, preview, navigate])

  useEffect(() => {
    if (allowed && !landed) setLanded(true)
  }, [allowed, landed])

  // Remember the step on screen (relaunch resumes here).
  useEffect(() => {
    if (allowed && routeStep && routeStep !== draft.step) setDraft((d) => ({ ...d, step: routeStep }))
  }, [allowed, routeStep, draft.step])

  // New step: start at the top and move focus to its heading (announced by screen readers).
  const firstRender = useRef(true)
  const direction = useRef(1)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.scrollTo?.({ top: 0 })
    document.getElementById(headingId)?.focus({ preventScroll: true })
  }, [step, headingId])

  // ---- Validation display ----------------------------------------------------------------------

  const errors = useMemo(() => validateStep(step, draft), [step, draft])
  const errorFor = useCallback(
    (field: string): string | undefined => {
      const key = errors[field]
      if (!key) return undefined
      return attempted.has(step) || touched.has(`${step}.${field}`) ? t(`errors.${key}`) : undefined
    },
    [errors, attempted, touched, step, t],
  )
  const touch = useCallback((field: string) => setTouched((prev) => (prev.has(`${step}.${field}`) ? prev : new Set(prev).add(`${step}.${field}`))), [step])

  // ---- Navigation ------------------------------------------------------------------------------

  const goTo = (target: StepId): void => {
    direction.current = stepIndex(target) >= index ? 1 : -1
    void navigate(onboardingPath(target), { state: { from: step } satisfies StepNavState })
  }

  const goBack = (): void => {
    if (index === 0) return
    const previous = stepAt(index - 1)
    direction.current = -1
    const from = (location.state as StepNavState | null)?.from
    if (from === previous) void navigate(-1)
    else void navigate(onboardingPath(previous), { replace: true })
  }

  const goNext = (): void => {
    if (hasErrors(errors)) {
      setAttempted((prev) => new Set(prev).add(step))
      void haptics.warning()
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    if (index === STEPS.length - 1) {
      void finish()
      return
    }
    const next = stepAt(index + 1)
    setDraft((d) => ({ ...d, step: next, furthest: Math.max(d.furthest, index + 1) }))
    goTo(next)
  }

  const finish = async (): Promise<void> => {
    if (finishingRef.current) return
    finishingRef.current = true
    setFinishing(true)
    setFinishFailed(false)
    try {
      await autosave.flush()
      if (preview) {
        toast({ message: t('preview.finished'), kind: 'info' })
        await navigate('/', { replace: true })
        return
      }
      finishedRef.current = true
      const result = await finishOnboarding(db, draft)
      // Keep the in-memory settings in step with what the transaction wrote.
      try {
        await setSetting('language', result.settings.language)
        await patchSetting('backup', result.settings.backup)
        await setSetting('onboarding', result.settings.onboarding)
      } catch (err) {
        reportError(err, { source: 'onboarding.syncSettings' })
      }
      void haptics.success()
      toast({ message: t('finish.done'), kind: 'success' })
      await navigate('/', { replace: true })
    } catch (err) {
      finishedRef.current = false
      if (err instanceof AlreadyOnboardedError) {
        // Another path (a second window, a restore) created the profile first: nothing was written.
        finishedRef.current = true
        toast({ message: t('finish.alreadyDone'), kind: 'info' })
        await navigate('/', { replace: true })
      } else if (err instanceof OnboardingIncompleteError) {
        setAttempted((prev) => new Set(prev).add(err.step))
        toast({ message: t('finish.incomplete'), kind: 'info' })
        goTo(err.step)
      } else {
        reportError(err, { source: 'onboarding.finish' })
        void haptics.error()
        setFinishFailed(true)
      }
    } finally {
      finishingRef.current = false
      setFinishing(false)
    }
  }

  // Enter in a text field moves to the next field; in the last one it acts as Next.
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>): void => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    const target = event.target as HTMLElement
    if (!(target instanceof HTMLInputElement) || !target.hasAttribute('data-onboarding-field')) return
    event.preventDefault()
    const fields = Array.from(formRef.current?.querySelectorAll<HTMLInputElement>('input[data-onboarding-field]:not(:disabled)') ?? [])
    const at = fields.indexOf(target)
    const next = at >= 0 ? fields[at + 1] : undefined
    if (next) next.focus()
    else goNext()
  }
  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    // Submits from portaled content (the PIN sheet) bubble through React; only our own form counts.
    if (event.target !== event.currentTarget) return
    goNext()
  }

  // ---- Render ----------------------------------------------------------------------------------

  const stepProps: StepProps = { draft, update, errorFor, touch, headingId }
  const stepNames = STEPS.map((id) => t(`steps.${id}`))
  const isLast = index === STEPS.length - 1
  const welcome = step === 'welcome'
  // Security without a PIN: the footer offers Skip for now (outlined, moves on) and Set a PIN
  // (filled, opens the PIN sheet): one primary, and every way forward sits in the footer.
  const offerPin = step === 'security' && securityPin !== 'set'
  const nextLabel = index === 0 ? t('actions.getStarted') : isLast ? t('actions.finish') : offerPin ? t('actions.skip') : t('actions.next')
  const summary = summaryRows(draft, t, i18n.language)
  // On tablets the summary stands beside every step after Welcome, so the page uses its width and the
  // officer sees the record take shape. It lists only what is answered (seven "Not set" rows are noise);
  // before the first answer it says what will appear there.
  const showSummary = wide && step !== 'welcome'
  const showFixNotice = attempted.has(step) && hasErrors(errors)

  const back =
    index > 0 ? (
      <Button variant="secondary" size="lg" onClick={goBack} className="shrink-0">
        {t('actions.back')}
      </Button>
    ) : null
  const next = (
    <Button
      type="submit"
      variant={offerPin ? 'secondary' : welcome ? 'on-hero' : 'primary'}
      size="lg"
      // No arrow on the way forward (craft rule D1): the label says what happens; Finish keeps its Check.
      trailingIcon={isLast ? Check : undefined}
      loading={finishing}
      className={compact ? 'min-w-0 flex-1' : 'min-w-40'}
      data-testid="onboarding-next"
    >
      {nextLabel}
    </Button>
  )
  const setPin = offerPin ? (
    <Button
      size="lg"
      leadingIcon={KeyRound}
      onClick={() => setPinSheetOpen(true)}
      disabled={securityPin === 'loading'}
      className={compact ? 'w-full' : 'min-w-40'}
      data-testid="onboarding-set-pin"
    >
      {t('security.setUp')}
    </Button>
  ) : null

  return (
    <OnboardingFrame hero={compact && welcome} autosave={<AutosaveIndicator status={answered ? autosave.status : 'idle'} onRetry={() => void autosave.retry()} />}>
      {compact && !welcome ? (
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3">
          <p aria-hidden className="min-w-0 truncate text-label font-strong text-text">
            {t('stepOfNamed', { current: index + 1, total: STEPS.length, name: stepNames[index] })}
          </p>
          <StepDots current={index} furthest={draft.furthest} names={stepNames} label={t('stepsLabel')} />
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1">
        {compact ? null : (
          <nav aria-label={t('stepsLabel')} className="mb-4 ml-4 w-60 shrink-0 self-start overflow-y-auto overscroll-contain rounded-sheet bg-surface shadow-(--shadow-soft-raised-1) expanded:w-72" style={{ maxHeight: 'calc(100% - 16px)' }}>
            <StepsList current={index} furthest={draft.furthest} openUpTo={preview ? STEPS.length - 1 : draft.furthest} names={stepNames} onSelect={goTo} />
          </nav>
        )}
        <main
          ref={mainRef}
          className={cn('min-w-0 flex-1 overflow-y-auto overscroll-contain', !compact && welcome && 'surface-hero relative isolate mx-4 mb-4 rounded-sheet')}
          style={{ scrollPaddingBottom: 96 }}
        >
          {!compact && welcome ? <WelcomeArt /> : null}
          <form
            ref={formRef}
            noValidate
            aria-labelledby={headingId}
            onSubmit={onSubmit}
            onKeyDown={onKeyDown}
            className="flex min-h-full flex-col"
            data-testid={`onboarding-step-${step}`}
          >
            {/* Left-aligned on the frame's gutter (never centred): the step column, then the summary once it has answers. */}
            <PageContainer variant="dashboard" padY={false} className="flex flex-1 items-start gap-10 py-6 medium:py-8">
              <motion.div
                key={step}
                initial={firstRender.current || reduced ? false : { opacity: 0, x: 24 * direction.current }}
                animate={{ opacity: 1, x: 0, transition: transitions.slow }}
                className="@container flex w-full max-w-2xl min-w-0 flex-col gap-6"
              >
                {step === 'welcome' ? <WelcomeStep headingId={headingId} /> : null}
                {step === 'profile' ? <ProfileStep {...stepProps} /> : null}
                {step === 'ship' ? <ShipStep {...stepProps} /> : null}
                {step === 'contract' ? <ContractStep {...stepProps} /> : null}
                {step === 'watch' ? <WatchStep {...stepProps} /> : null}
                {step === 'templates' ? <TemplatesStep {...stepProps} /> : null}
                {step === 'security' ? <SecurityStep headingId={headingId} sheetOpen={pinSheetOpen} onSheetOpenChange={setPinSheetOpen} onPinStateChange={setSecurityPin} /> : null}
                {step === 'backup' ? <BackupStep {...stepProps} /> : null}
                {showFixNotice ? <InlineNotice kind="error">{t('errors.fixBelow')}</InlineNotice> : null}
                {finishFailed ? (
                  <InlineNotice kind="error" title={t('finish.failedTitle')}>
                    {t('finish.failedBody')}
                  </InlineNotice>
                ) : null}
              </motion.div>
              {showSummary ? <SetupSummary draft={draft} rows={summary} /> : null}
            </PageContainer>
            {/*
              The footer spans the whole content area: Back on the left gutter, the way forward on the
              right. In short windows (phone landscape, under 500 dp tall) it joins the scroll instead of
              sticking, so the form keeps the height.
            */}
            <div className={cn('sticky bottom-0 pb-safe [@media(max-height:499px)]:static', !welcome && 'border-t border-border bg-bg')}>
              {compact && offerPin ? (
                <div className="flex flex-col gap-3 px-4 py-3">
                  <div className="flex items-center gap-3">
                    {back}
                    {next}
                  </div>
                  {setPin}
                </div>
              ) : compact ? (
                <div className="flex w-full items-center gap-3 px-4 py-3">
                  {back}
                  {next}
                </div>
              ) : (
                // Bound to the form column (Fitts): the same flex row as the content above, so Back sits
                // under the form's left edge and the way forward under its right edge, never a screen away.
                <PageContainer variant="dashboard" padY={false} className={cn('flex gap-10', welcome ? 'py-6' : 'py-3')}>
                  <div className="flex w-full max-w-2xl min-w-0 flex-wrap items-center gap-3">
                    {back}
                    {welcome ? null : <span aria-hidden className="flex-1" />}
                    {next}
                    {setPin}
                  </div>
                  {showSummary ? <span aria-hidden className={SUMMARY_WIDTH} /> : null}
                </PageContainer>
              )}
            </div>
          </form>
        </main>
      </div>
    </OnboardingFrame>
  )
}

/** Width of the summary column beside the form (and of its spacer in the footer row). */
const SUMMARY_WIDTH = 'w-80 shrink-0 wide:w-88'

/** The draft's answers without the position fields (step, furthest), for the "Saved" latch. */
function answersKey(draft: OnboardingDraft): string {
  const { step: _step, furthest: _furthest, ...answers } = draft
  return JSON.stringify(answers)
}

interface SummaryRow {
  id: string
  label: string
  value: string
  numeric?: boolean
}

function summaryRows(draft: OnboardingDraft, t: (key: string) => string, language: string): SummaryRow[] {
  const date = (ymd: string | null): string => (ymd && isValidYmd(ymd) ? formatYmd(ymd, language) : '')
  const shipType = SHIP_TYPES.find((type) => type.value === draft.ship.shipType)
  return [
    { id: 'name', label: t('profile.fullName'), value: draft.profile.fullName.trim() },
    { id: 'rank', label: t('profile.rank'), value: draft.profile.rank.trim() },
    { id: 'ship', label: t('ship.name'), value: draft.ship.name.trim() },
    { id: 'type', label: t('ship.shipType'), value: shipType ? t(`ship.types.${shipType.key}`) : '' },
    { id: 'imo', label: t('ship.imo'), value: draft.ship.imo.trim(), numeric: true },
    { id: 'signOn', label: t('contract.signOn'), value: date(draft.contract.signOnDate.trim()), numeric: true },
    { id: 'signOff', label: t('contract.plannedSignOff'), value: date(plannedSignOff(draft.contract)), numeric: true },
  ]
}

/**
 * Live summary beside the form on large windows: the answers so far, read straight from the draft,
 * so the officer sees the record take shape (ship, contract dates, the watch strip) while typing.
 * Read-only; every value is changed in its own step.
 */
function SetupSummary({ draft, rows }: { draft: OnboardingDraft; rows: readonly SummaryRow[] }) {
  const { t } = useTranslation('onboarding')
  const answered = rows.filter((row) => row.value !== '')
  return (
    // Flat: read-only particulars. Every value is changed in its own step.
    <Card
      as="section"
      variant="flat"
      aria-labelledby="onboarding-summary-title"
      data-testid="onboarding-summary"
      className={cn('sticky top-8 flex flex-col gap-5', SUMMARY_WIDTH)}
    >
      <h2 id="onboarding-summary-title" className="text-title font-strong text-text">
        {t('summary.title')}
      </h2>
      {answered.length > 0 ? (
        <KeyValue layout="inline" emptyText={t('summary.notSet')} rows={answered} />
      ) : (
        <p className="text-body text-text-muted">{t('summary.empty')}</p>
      )}
      <div className="flex flex-col gap-2 border-t border-divider pt-4">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-label font-strong text-text-muted">{t('steps.watch')}</span>
          <span className="text-body text-text">{t(`watch.patterns.${draft.watch.pattern}`)}</span>
        </p>
        <WatchStrip blocks={draft.watch.blocks} />
      </div>
    </Card>
  )
}
