import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { RecordedAnswer } from '@/data/repositories'
import { Button, Card, EmptyState, Figures, PageContainer, ProgressBar, Tag, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { Check, CircleCheck, ICON_SIZES, ICON_STROKE, RotateCcw, TriangleAlert } from '@/design/icons'
import { shipDateAt } from '@/domain/jobOrders'
import { type StudyQuestion, type StudyResult, choicesOf, planToday, sessionPractice, sessionToday } from '@/domain/study'
import { useMinuteClock } from '@/features/home/useClock'
import { formatYmd } from '@/lib/dates'

import { STUDY_BASE, practicePath, selectQuestions, selectionFrom } from './model'
import { QuestionFigure, ResultChip } from './parts'
import { StudyFallback } from './StudyFallback'
import { type StudyApi, type StudyData, useStudyData } from './useStudyData'

// Tablets: the buttons stand right under the question, and the explanation opens below them. Phones: the buttons
// stay at the bottom edge, for the thumb.
const ROOMY_ACTIONS = '[@media(min-width:600px)_and_(min-height:500px)]:static [@media(min-width:600px)_and_(min-height:500px)]:order-1 [@media(min-width:600px)_and_(min-height:500px)]:mx-0 [@media(min-width:600px)_and_(min-height:500px)]:mt-0 [@media(min-width:600px)_and_(min-height:500px)]:border-t-0 [@media(min-width:600px)_and_(min-height:500px)]:px-0 [@media(min-width:600px)_and_(min-height:500px)]:py-1'
const ROOMY_EXPLANATION = '[@media(min-width:600px)_and_(min-height:500px)]:order-2 [@media(min-width:600px)_and_(min-height:500px)]:mb-6'
/** Numbers in bold text stay as bold as the words around them. */
const EVEN_FIGURES = '[&_.numerals]:[font-weight:inherit]'

/** A session (`/study/session`): today's questions, or practice of a chosen set (`?practice=1`). */
export default function SessionScreen() {
  const { settings } = useSettings()
  const [params] = useSearchParams()
  const today = shipDateAt(useMinuteClock(), settings.time.zoneOffsetMinutes)
  const api = useStudyData(today)
  // Another round, or another set, starts afresh.
  const [round, setRound] = useState(0)
  if (api.load.state !== 'ready' || !api.load.data.person) return <StudyFallback api={api} />
  return <Session key={`${params.toString()} ${round}`} api={api} data={api.load.data} params={params} today={today} newPerDay={settings.study.newPerDay} onAgain={() => setRound((n) => n + 1)} />
}

interface SessionProps {
  api: StudyApi
  data: StudyData
  params: URLSearchParams
  today: string
  newPerDay: number
  onAgain: () => void
}

interface Step {
  question: StudyQuestion
  /** Asked again after a wrong answer: practice only, neither stored nor counted. */
  retry: boolean
}

interface Outcome {
  right: boolean
  recorded: RecordedAnswer | null
  guessed: boolean
}

function Session({ api, data, params, today, newPerDay, onAgain }: SessionProps) {
  const { t, i18n } = useTranslation('study')
  const { settings } = useSettings()
  const practice = params.get('practice') === '1'
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31))
  // The set is fixed when the session starts: answers change what is due, not what is asked next.
  const [queue] = useState(() => (practice ? sessionPractice(selectQuestions(data.questions, data.states, selectionFrom(params)), data.states, today, seed) : sessionToday(planToday(data.questions, data.states, today, newPerDay), seed)))
  const [steps, setSteps] = useState<Step[]>(() => queue.map((question) => ({ question, retry: false })))
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [shown, setShown] = useState(false)
  const [missed, setMissed] = useState<StudyQuestion[]>([])
  const [done, setDone] = useState(0)
  const [busy, setBusy] = useState(false)
  const promptRef = useRef<HTMLHeadingElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  // A new question starts at its text; a result is brought into view above the buttons.
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) {
      moved.current = true
      return
    }
    promptRef.current?.focus({ preventScroll: true })
    promptRef.current?.closest('main')?.scrollTo?.({ top: 0 })
  }, [at])
  useEffect(() => {
    if (outcome || shown) resultRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [outcome, shown])

  if (queue.length === 0) return <NothingToAsk practice={practice} nextDue={planToday(data.questions, data.states, today, newPerDay).nextDue} />

  const step = steps[at]
  if (!step) {
    const plan = planToday(data.questions, data.states, today, newPerDay)
    const left = practice ? 0 : plan.due.length + plan.fresh.length
    return <Finished total={queue.length} missed={missed} left={left} practice={practice} onAgain={onAgain} />
  }
  const { question, retry } = step
  const card = question.wrong.length === 0

  const finish = async (right: boolean): Promise<Outcome | null> => {
    if (busy) return null
    setBusy(true)
    try {
      const recorded = retry ? null : await api.record(question, right ? 'right' : 'wrong', shipDateAt(Date.now(), settings.time.zoneOffsetMinutes))
      void (right ? haptics.success() : haptics.error())
      if (right) setDone((n) => n + 1)
      else {
        setSteps((list) => [...list, { question, retry: true }])
        if (!retry) setMissed((list) => [...list, question])
      }
      return { right, recorded, guessed: false }
    } catch (err) {
      reportError(err, { source: 'study.record' })
      void haptics.error()
      toast({ message: t('saveFailed'), kind: 'error' })
      return null
    } finally {
      setBusy(false)
    }
  }
  const next = (): void => {
    setPicked(null)
    setOutcome(null)
    setShown(false)
    setAt((n) => n + 1)
  }
  const check = async (choice: string | null): Promise<void> => {
    const result = await finish(choice === question.answer)
    if (result) setOutcome(result)
  }
  const grade = async (right: boolean): Promise<void> => {
    if (await finish(right)) next()
  }
  const guessed = async (): Promise<void> => {
    if (!outcome?.recorded || busy) return
    setBusy(true)
    try {
      const recorded = await api.change(question, outcome.recorded, 'guessed' satisfies StudyResult)
      setOutcome({ ...outcome, recorded, guessed: true })
    } catch (err) {
      reportError(err, { source: 'study.guessed' })
      void haptics.error()
      toast({ message: t('saveFailed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const returns = outcome?.recorded ? t(outcome.guessed ? 'session.returnsGuess' : outcome.right ? 'session.returns' : 'session.returnsWrong', { date: formatYmd(outcome.recorded.state.due, i18n.language) }) : t('session.notCounted')
  const explained = outcome !== null || shown

  return (
    <PageContainer variant="form" className="flex min-h-full flex-col gap-4 pb-0 medium:pb-0" data-testid="study-session" data-question={question.id}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ProgressBar value={done} max={queue.length} label={t('session.progress')} valueText={t('session.done', { done, total: queue.length })} className="min-w-0 flex-1" />
        {retry ? <Tag icon={RotateCcw} size="sm" label={t('session.again')} /> : null}
      </div>

      <Card as="section" aria-labelledby="study-prompt" className="flex flex-col gap-4">
        <p className="text-label text-text-muted">{t(`category.${question.category}`)}</p>
        <div className={cn('flex flex-col gap-4', question.figure && 'medium:flex-row-reverse medium:items-start medium:gap-6')}>
          {question.figure ? <QuestionFigure figure={question.figure} className="medium:w-64 medium:shrink-0" /> : null}
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <h2 id="study-prompt" ref={promptRef} tabIndex={-1} className="max-w-[48ch] text-title font-strong text-pretty text-text outline-none">
              {question.prompt}
            </h2>
            {card ? null : (
              <Choices
                key={at}
                question={question}
                choices={choicesOf(question, seed + at)}
                picked={picked}
                checked={outcome !== null}
                onPick={setPicked}
              />
            )}
          </div>
        </div>
      </Card>

      <div ref={resultRef} aria-live="polite" className={cn('scroll-mb-32 empty:hidden', ROOMY_EXPLANATION)}>
        {explained ? (
          <Card as="section" aria-label={t('session.explanation')} className="flex flex-col gap-3" data-testid="study-explanation">
            {outcome ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <ResultChip right={outcome.right} />
                <p className="text-body text-text-muted" data-testid="study-returns">
                  <Figures text={returns} />
                </p>
              </div>
            ) : null}
            {card ? <p className="text-body-lg font-strong whitespace-pre-line text-text">{question.answer}</p> : null}
            {question.explanation ? (
              <p className="max-w-[64ch] text-body whitespace-pre-line text-text">
                <Figures text={question.explanation} />
              </p>
            ) : null}
            {question.reference ? <p className="text-label text-text-muted">{question.reference}</p> : null}
          </Card>
        ) : null}
      </div>

      {/* The buttons keep one place, so checking and going on is one spot. */}
      <div className={cn('sticky bottom-0 z-10 -mx-4 mt-auto flex flex-row-reverse flex-wrap items-center justify-start gap-3 border-t border-divider bg-bg px-4 py-3 medium:-mx-6 medium:px-6', ROOMY_ACTIONS)} data-testid="study-actions">
        {outcome ? (
          <>
            {/* It stands where "Check answer" stood: the second tap of a double tap must not skip the explanation. */}
            <Button variant="primary" onClick={(event) => (event.detail > 1 ? undefined : next())} disabled={busy} className="min-w-40 flex-1 medium:flex-none" data-testid="study-next">
              {t(at + 1 < steps.length ? 'session.next' : 'session.finish')}
            </Button>
            {outcome.right && outcome.recorded && !outcome.guessed ? (
              <Button variant="secondary" onClick={() => void guessed()} disabled={busy} data-testid="study-guessed">
                {t('session.guessed')}
              </Button>
            ) : null}
          </>
        ) : card ? (
          shown ? (
            <>
              <Button variant="primary" onClick={() => void grade(true)} disabled={busy} className="min-w-36 flex-1 medium:flex-none" data-testid="study-knew">
                {t('session.knew')}
              </Button>
              <Button variant="secondary" onClick={() => void grade(false)} disabled={busy} className="min-w-36 flex-1 medium:flex-none" data-testid="study-not-known">
                {t('session.didNotKnow')}
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={() => setShown(true)} className="min-w-40 flex-1 medium:flex-none" data-testid="study-show">
              {t('session.show')}
            </Button>
          )
        ) : (
          <>
            <Button variant="primary" onClick={() => void check(picked)} disabled={busy || picked === null} className="min-w-40 flex-1 medium:flex-none" data-testid="study-check">
              {t('session.check')}
            </Button>
            <Button variant="ghost" onClick={() => void check(null)} disabled={busy} data-testid="study-unknown">
              {t('session.unknown')}
            </Button>
          </>
        )}
      </div>
    </PageContainer>
  )
}

interface ChoicesProps {
  question: StudyQuestion
  choices: readonly string[]
  picked: string | null
  checked: boolean
  onPick: (choice: string) => void
}

/** The choices as a radiogroup: one tab stop, arrow keys move and choose. After the check, icon and word mark them. */
function Choices({ question, choices, picked, checked, onPick }: ChoicesProps) {
  const { t } = useTranslation('study')
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const at = picked === null ? -1 : choices.indexOf(picked)
  const onKeyDown = (event: KeyboardEvent): void => {
    if (checked) return
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const from = at >= 0 ? at : refs.current.findIndex((node) => node === document.activeElement)
    const to = (from + step + choices.length) % choices.length
    onPick(choices[to]!)
    refs.current[to]?.focus()
  }
  return (
    <div role="radiogroup" aria-labelledby="study-prompt" onKeyDown={onKeyDown} className={cn('flex flex-col gap-2', !question.figure && '[@media(min-width:600px)_and_(max-height:499px)]:grid [@media(min-width:600px)_and_(max-height:499px)]:grid-cols-2')} data-testid="study-choices">
      {choices.map((choice, i) => {
        const right = checked && choice === question.answer
        const wrong = checked && choice === picked && !right
        const chosen = !checked && choice === picked
        return (
          <button
            key={choice}
            ref={(node) => {
              refs.current[i] = node
            }}
            type="button"
            role="radio"
            aria-checked={choice === picked}
            aria-disabled={checked || undefined}
            tabIndex={i === Math.max(0, at) ? 0 : -1}
            data-press={checked ? undefined : 'sink'}
            data-mark={right ? 'right' : wrong ? 'wrong' : undefined}
            onClick={() => {
              if (checked) return
              if (choice !== picked) void haptics.selection()
              onPick(choice)
            }}
            className={cn(
              'flex min-h-14 items-center gap-3 rounded-inner border px-4 py-2 text-left text-body-lg transition-colors duration-(--duration-1) ease-out',
              right ? 'border-status-ok-border bg-status-ok-bg text-text' : wrong ? 'border-status-overdue-border bg-status-overdue-bg text-text' : chosen ? 'border-accent bg-accent-muted font-strong text-accent-text' : 'border-outline bg-surface-raised text-text',
              checked ? cn('cursor-default', !right && !wrong && 'text-text-muted') : 'cursor-pointer',
              !checked && !chosen && 'hover:bg-state-hover active:bg-state-pressed',
            )}
          >
            <span className={cn('min-w-0 flex-1', EVEN_FIGURES)}>
              <Figures text={choice} />
            </span>
            {right || wrong ? (
              <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-label font-strong', right ? 'text-status-ok-fg' : 'text-status-overdue-fg')}>
                {right ? <CircleCheck aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} /> : <TriangleAlert aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />}
                {t(right ? 'session.rightAnswer' : 'session.yourAnswer')}
              </span>
            ) : chosen ? (
              <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

function Finished({ total, missed, left, practice, onAgain }: { total: number; missed: readonly StudyQuestion[]; left: number; practice: boolean; onAgain: () => void }) {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [])
  const leave = (): void => void navigate(STUDY_BASE, { replace: true })
  return (
    <PageContainer variant="form" className="flex flex-col gap-4" data-testid="study-finished">
      <Card as="section" aria-labelledby="study-finished-title" className="flex flex-col gap-4">
        <div>
          <h2 id="study-finished-title" ref={headingRef} tabIndex={-1} className="text-headline font-strong text-text outline-none">
            {t('finished.score', { right: total - missed.length, total })}
          </h2>
          <p className="mt-1 text-body text-text-muted">
            <Figures text={left > 0 ? t('finished.left', { count: left }) : t(practice ? 'finished.practice' : 'finished.allDone')} />
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {left > 0 ? (
            <>
              <Button variant="primary" onClick={onAgain} data-testid="study-more">
                {t('finished.continue')}
              </Button>
              <Button variant="secondary" onClick={leave} data-testid="study-leave">
                {t('finished.leave')}
              </Button>
            </>
          ) : (
            <>
              <Button variant="primary" onClick={leave} data-testid="study-leave">
                {t('finished.leave')}
              </Button>
              {practice ? (
                <Button variant="secondary" onClick={onAgain} data-testid="study-more">
                  {t('finished.practiseAgain')}
                </Button>
              ) : null}
            </>
          )}
        </div>
      </Card>
      {missed.length > 0 ? (
        <Card as="section" aria-labelledby="study-missed-title" className="flex flex-col">
          <h2 id="study-missed-title" className="pb-2 text-title font-strong text-text">
            {t('finished.missed')}
          </h2>
          <ul className="m-0 flex list-none flex-col p-0">
            {missed.map((q) => (
              <li key={q.id} className="border-t border-divider py-3 first:border-t-0 last:pb-0">
                <p className="text-body text-text-muted">{q.prompt}</p>
                <p className={cn('text-body font-strong text-text', EVEN_FIGURES)}>
                  <Figures text={q.answer} />
                </p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </PageContainer>
  )
}

function NothingToAsk({ practice, nextDue }: { practice: boolean; nextDue: string | null }) {
  const { t, i18n } = useTranslation('study')
  const navigate = useNavigate()
  return (
    <PageContainer data-testid="study-nothing">
      <EmptyState
        icon={CircleCheck}
        title={t(practice ? 'nothing.practiceTitle' : 'today.nothing')}
        body={practice ? t('nothing.practiceBody') : nextDue ? t('today.next', { date: formatYmd(nextDue, i18n.language) }) : t('today.noNext')}
        action={
          <Button variant="tonal" onClick={() => void navigate(practice ? STUDY_BASE : practicePath(), { replace: true })}>
            {t(practice ? 'finished.leave' : 'today.practise')}
          </Button>
        }
      />
    </PageContainer>
  )
}
