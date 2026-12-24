import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, Card, Figures, PageContainer, ProgressBar, toast } from '@/design/components'
import { ScrollText } from '@/design/icons'
import { type QuizQuestion, type QuizTopic, QUIZ_TOPICS, composeQuiz, isQuizTopic } from '@/domain/colregs/quiz'
import { shipDateAt } from '@/domain/jobOrders'
import { Choices } from '@/features/study/Choices'
import { ACTION_BAR } from '@/features/study/format'
import { ResultChip } from '@/features/study/parts'
import { StudyFallback } from '@/features/study/StudyFallback'

import { COLREGS_BASE, rulePath } from './model'
import { QuizPicture } from './QuizPicture'
import { QuizProgress } from './QuizProgress'
import { choiceText, reasonOf } from './quizWords'
import { type QuizApi, useQuizData } from './useQuizData'

const MAIN_BUTTON = 'min-w-40 flex-1 medium:flex-none [@media(max-height:499px)]:min-w-0 [@media(max-height:499px)]:px-5'

/** The picture quiz (`/study/colregs/quiz`, `?topic=`): ten pictures, each of which explains itself after the answer. */
export default function QuizScreen() {
  const [params] = useSearchParams()
  const api = useQuizData()
  const [round, setRound] = useState(0)
  const asked = params.get('topic')
  const topic = isQuizTopic(asked) ? asked : null
  if (api.load.state !== 'ready' || !api.load.person) return <StudyFallback api={api} />
  return <Round key={`${topic} ${round}`} api={api} topic={topic} onAgain={() => setRound((n) => n + 1)} />
}

function Round({ api, topic, onAgain }: { api: QuizApi; topic: QuizTopic | null; onAgain: () => void }) {
  const { t } = useTranslation('colregs')
  const { settings } = useSettings()
  const navigate = useNavigate()
  const answers = api.load.state === 'ready' ? api.load.answers : []
  // The round is fixed when it starts: an answer changes what comes next time, not now.
  const [questions] = useState(() => composeQuiz(topic, answers, Math.floor(Math.random() * 2 ** 31)))
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [right, setRight] = useState<boolean | null>(null)
  const [missed, setMissed] = useState<QuizQuestion[]>([])
  const [busy, setBusy] = useState(false)
  const promptRef = useRef<HTMLHeadingElement>(null)

  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) {
      moved.current = true
      return
    }
    promptRef.current?.focus({ preventScroll: true })
    promptRef.current?.closest('main')?.scrollTo?.({ top: 0 })
  }, [at])

  const question = questions[at]
  if (!question) return <Finished total={questions.length} missed={missed} api={api} topic={topic} onAgain={onAgain} />

  const texts = question.choices.map((c) => choiceText(t, question.topic, c))
  const answer = choiceText(t, question.topic, question.answer)
  const reason = reasonOf(t, question)
  const answered = right !== null

  const check = async (choice: string | null): Promise<void> => {
    if (busy) return
    setBusy(true)
    const good = choice === answer
    try {
      await api.record({ topic: question.topic, item: question.item, right: good, day: shipDateAt(Date.now(), settings.time.zoneOffsetMinutes) })
      void (good ? haptics.success() : haptics.error())
      if (!good) setMissed((list) => [...list, question])
      setRight(good)
    } catch (err) {
      reportError(err, { source: 'colregs.record' })
      void haptics.error()
      toast({ message: t('quiz.saveFailed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }
  const next = (): void => {
    setPicked(null)
    setRight(null)
    setAt((n) => n + 1)
  }

  return (
    <PageContainer variant="dashboard" className="flex min-h-full flex-col gap-4 pb-0 medium:pb-0" data-testid="quiz" data-item={question.item}>
      <ProgressBar value={at + (answered ? 1 : 0)} max={questions.length} label={t('quiz.progress')} valueText={t('quiz.done', { done: at + (answered ? 1 : 0), total: questions.length })} />
      <div className="grid grid-cols-1 items-start gap-4 expanded:grid-cols-[minmax(0,1fr)_minmax(340px,42%)] expanded:gap-6 [@media(min-width:600px)_and_(max-height:499px)]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] [@media(min-width:600px)_and_(max-height:499px)]:gap-6">
        <Card as="section" padding="none" className="min-w-0 overflow-hidden [@media(min-width:600px)_and_(max-height:499px)]:sticky [@media(min-width:600px)_and_(max-height:499px)]:top-3" aria-label={t(`quiz.topic.${question.topic}`)}>
          <QuizPicture key={at} question={question} answered={answered} />
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <h2 id="quiz-prompt" ref={promptRef} tabIndex={-1} className="text-headline font-strong text-pretty text-text outline-none">
              {t(`quiz.ask.${question.topic}`)}
            </h2>
            {question.topic === 'giveWay' || question.topic === 'fog' ? <p className="mt-1 text-body text-text-muted">{t(`quiz.hint.${question.topic}`)}</p> : null}
          </div>
          <Choices key={at} labelledBy="quiz-prompt" choices={texts} picked={picked} answer={answered ? answer : undefined} onPick={setPicked} fold />
          <div aria-live="polite" className="empty:hidden">
            {answered ? (
              <Card as="section" aria-label={t('quiz.why')} className="flex flex-col items-start gap-2" data-testid="quiz-reason">
                <ResultChip right={right} />
                <p className="max-w-[64ch] text-body text-pretty text-text">
                  <Figures text={reason.text} />
                </p>
                {'aspect' in question ? <p className="text-label text-text-muted">{t('quiz.drag')}</p> : null}
              </Card>
            ) : null}
          </div>
          <div className={ACTION_BAR} data-testid="quiz-actions">
            {answered ? (
              <>
                <Button onClick={(event) => (event.detail > 1 ? undefined : next())} className={MAIN_BUTTON} data-testid="quiz-next">
                  {t(at + 1 < questions.length ? 'quiz.next' : 'quiz.finish')}
                </Button>
                <Button variant="secondary" leadingIcon={ScrollText} onClick={() => void navigate(rulePath(String(reason.rule)))} data-testid="quiz-rule">
                  {t('quiz.rule', { rule: reason.rule })}
                </Button>
              </>
            ) : (
              <>
                <Button onClick={() => void check(picked)} disabled={busy || picked === null} className={MAIN_BUTTON} data-testid="quiz-check">
                  {t('quiz.check')}
                </Button>
                <Button variant="ghost" onClick={() => void check(null)} disabled={busy} className="[@media(max-height:499px)]:px-3" data-testid="quiz-unknown">
                  {t('quiz.unknown')}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  )
}

function Finished({ total, missed, api, topic, onAgain }: { total: number; missed: readonly QuizQuestion[]; api: QuizApi; topic: QuizTopic | null; onAgain: () => void }) {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [])
  return (
    <PageContainer variant="form" className="flex flex-col gap-4" data-testid="quiz-finished">
      <Card as="section" aria-labelledby="quiz-score" className="flex flex-col gap-4">
        <div>
          <h2 id="quiz-score" ref={headingRef} tabIndex={-1} className="text-headline font-strong text-text outline-none">
            {t('quiz.score', { right: total - missed.length, total })}
          </h2>
          <p className="mt-1 text-body text-text-muted">{t(missed.length === 0 ? 'quiz.allRight' : 'quiz.someWrong')}</p>
        </div>
        <QuizProgress answers={api.load.state === 'ready' ? api.load.answers : []} topics={topic ? [topic] : QUIZ_TOPICS} />
        <div className="flex flex-wrap gap-3">
          <Button onClick={onAgain} data-testid="quiz-again">
            {t('quiz.again')}
          </Button>
          <Button variant="secondary" onClick={() => void navigate(COLREGS_BASE, { replace: true })} data-testid="quiz-leave">
            {t('quiz.leave')}
          </Button>
        </div>
      </Card>
      {missed.length > 0 ? (
        <Card as="section" aria-labelledby="quiz-missed" className="flex flex-col">
          <h2 id="quiz-missed" className="pb-2 text-title font-strong text-text">
            {t('quiz.missed')}
          </h2>
          <ul className="m-0 flex list-none flex-col p-0">
            {missed.map((q, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-divider py-3 first:border-t-0 last:pb-0">
                <span className="min-w-0 flex-1">
                  <span className="block text-body text-text-muted">{t(`quiz.ask.${q.topic}`)}</span>
                  <span className="block text-body font-strong text-text">{choiceText(t, q.topic, q.answer)}</span>
                </span>
                <Button variant="tonal" onClick={() => void navigate(rulePath(String(reasonOf(t, q).rule)))} aria-label={t('openRule', { rule: reasonOf(t, q).rule })}>
                  {t('quiz.rule', { rule: reasonOf(t, q).rule })}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </PageContainer>
  )
}
