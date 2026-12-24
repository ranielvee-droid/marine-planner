import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { useDb, useRepos, useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, Card, EmptyState, Figures, HeroCard, PageContainer, PillGroup, Readout, StatusChip, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { ClipboardCheck, Trash2 } from '@/design/icons'
import { shipDateAt } from '@/domain/jobOrders'
import type { StudyQuestion } from '@/domain/study'
import { type ExamItem, type StudyExam, examScore } from '@/domain/studyExam'
import { formatYmd } from '@/lib/dates'

import { CATEGORY_ICONS, EVEN_FIGURES, useExamName } from './format'
import { EXAM_BASE, EXAM_RUN_PATH, examPath, practiceExamPath } from './model'
import { LegendItem, PartsBar, PassedChip, QuestionFigure, ResultChip } from './parts'
import { StudyFallback } from './StudyFallback'
import { type StudyApi, useStudyData } from './useStudyData'

const PART_FILL = { right: 'bg-chart-strong', wrong: 'bg-chart-soft', open: 'bg-progress-track' } as const
const REVIEWS = ['missed', 'marked', 'all'] as const
type Review = (typeof REVIEWS)[number]

/** One mock exam (`/study/exam/:id`): the score, each subject, and every question with its answer. */
export default function ExamResultScreen() {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  const { id } = useParams()
  const { settings } = useSettings()
  const [today] = useState(() => shipDateAt(Date.now(), settings.time.zoneOffsetMinutes))
  const api = useStudyData(today)
  if (api.load.state !== 'ready' || !api.load.data.person) return <StudyFallback api={api} />
  const exam = api.load.data.exams.find((e) => e.id === id)
  if (exam && exam.finishedAt !== null) return <Result key={exam.id} api={api} exam={exam} questions={api.load.data.questions} />
  return (
    <PageContainer data-testid="exam-missing">
      <EmptyState
        icon={ClipboardCheck}
        title={t(exam ? 'exam.runningTitle' : 'exam.missingTitle')}
        body={t(exam ? 'exam.runningBody' : 'exam.missingBody')}
        action={
          <Button variant="tonal" onClick={() => void navigate(exam ? EXAM_RUN_PATH : EXAM_BASE, { replace: true })}>
            {t(exam ? 'exam.continue' : 'exam.toExams')}
          </Button>
        }
      />
    </PageContainer>
  )
}

function Result({ api, exam, questions }: { api: StudyApi; exam: StudyExam; questions: readonly StudyQuestion[] }) {
  const { t, i18n } = useTranslation('study')
  const navigate = useNavigate()
  const db = useDb()
  const repos = useRepos()
  const name = useExamName()
  const score = useMemo(() => examScore(exam), [exam])
  const missed = score.total - score.right
  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions])
  const canPractise = exam.items.some((i) => !i.right && byId.has(i.questionId))
  const date = formatYmd(exam.day, i18n.language)

  const remove = async (): Promise<void> => {
    try {
      const row = await api.removeExam(exam.id)
      void haptics.success()
      void navigate(EXAM_BASE, { replace: true })
      const undo = (): void => {
        repos.studyExam.restore(db, row).then(
          () => void navigate(examPath(row.id)),
          (err: unknown) => reportError(err, { source: 'study.examUndoDelete' }),
        )
      }
      toast({ message: t('exam.deleted'), kind: 'success', action: { label: t('undo'), onAction: undo } })
    } catch (err) {
      reportError(err, { source: 'study.examDelete' })
      void haptics.error()
      toast({ message: t('saveFailed'), kind: 'error' })
    }
  }

  return (
    <PageContainer variant="wide" className="items-start gap-4 medium:gap-5" data-testid="exam-result">
      <HeroCard className="col-span-full" aria-labelledby="exam-result-title" data-testid="exam-result-hero" data-state={score.passed ? 'passed' : 'not-passed'}>
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <h2 id="exam-result-title" className="text-title font-strong">
            {name(exam)}, <span className="numerals [font-weight:inherit]">{date}</span>
          </h2>
          <PassedChip passed={score.passed} />
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-x-12 gap-y-4">
          <Readout value={t('exam.percent', { percent: score.percent })} label={<Figures text={t('exam.rightOf', { right: score.right, total: score.total })} />} data-testid="exam-score" />
          <dl className="m-0 grid grid-cols-3 gap-x-6">
            {[
              { id: 'pass', label: t('exam.passMark'), value: t('exam.percent', { percent: exam.passMark }) },
              { id: 'time', label: t('exam.timeUsed'), value: t('exam.minutes', { count: score.usedMinutes }) },
              { id: 'open', label: t('exam.open'), value: String(score.open) },
            ].map((fact) => (
              <div key={fact.id} className="flex min-w-0 flex-col-reverse justify-end">
                <dt className="text-label text-on-hero-muted">{fact.label}</dt>
                <dd className="numerals m-0 text-title font-strong">{fact.value}</dd>
              </div>
            ))}
          </dl>
          {canPractise ? (
            <Button variant="on-hero" onClick={() => void navigate(practiceExamPath(exam.id))} className="w-full medium:ml-auto medium:w-auto" data-testid="exam-practise">
              {t('exam.practise', { count: missed })}
            </Button>
          ) : null}
        </div>
        {score.timeUp ? <p className="mt-4 max-w-[60ch] text-body text-on-hero-muted">{t('exam.ranOut')}</p> : null}
      </HeroCard>

      <div className={cn('flex min-w-0 flex-col gap-4 medium:gap-5 expanded:sticky expanded:top-6', score.parts.length < 2 && 'expanded:order-1')}>
        {score.parts.length > 1 ? (
          <Card as="section" aria-labelledby="exam-parts-title" className="flex flex-col gap-3" data-testid="exam-parts">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <h2 id="exam-parts-title" className="text-title font-strong text-text">
                {t('subjects.title')}
              </h2>
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {(['right', 'wrong', 'open'] as const).map((part) => (
                  <LegendItem key={part} fill={PART_FILL[part]} label={t(`exam.part.${part}`)} />
                ))}
              </span>
            </div>
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {score.parts.map((part) => {
                const Icon = CATEGORY_ICONS[part.category]
                return (
                  <li key={part.category} className="flex flex-col gap-1.5">
                    <span className="flex items-baseline justify-between gap-3 text-body">
                      <span className="flex items-center gap-2 font-strong text-text">
                        <Icon aria-hidden size={20} strokeWidth={2} className="shrink-0 text-accent-text" />
                        {t(`category.${part.category}`)}
                      </span>
                      <span className="text-label text-text-muted">
                        <Figures text={t('exam.rightOf', { right: part.right, total: part.total })} />
                      </span>
                    </span>
                    <PartsBar parts={(['right', 'wrong', 'open'] as const).map((p) => ({ id: p, count: part[p], fill: PART_FILL[p] }))} />
                  </li>
                )
              })}
            </ul>
          </Card>
        ) : null}
        <div className="flex">
          <Button variant="danger-ghost" leadingIcon={Trash2} flush onClick={() => void remove()} data-testid="exam-delete">
            {t('exam.delete')}
          </Button>
        </div>
      </div>
      <ReviewCard exam={exam} questions={byId} className={score.parts.length < 2 ? 'col-span-full' : undefined} />
    </PageContainer>
  )
}

function ReviewCard({ exam, questions, className }: { exam: StudyExam; questions: ReadonlyMap<string, StudyQuestion>; className?: string }) {
  const { t } = useTranslation('study')
  const lines = exam.items.map((item, i) => ({ item, n: i + 1 }))
  const pick = (review: Review) => lines.filter(({ item }) => (review === 'all' ? true : review === 'marked' ? item.marked : !item.right))
  const [review, setReview] = useState<Review>(() => (pick('missed').length > 0 ? 'missed' : 'all'))
  const shown = pick(review)
  return (
    <Card as="section" aria-labelledby="exam-review-title" className={cn('flex min-w-0 flex-col gap-3', className)} data-testid="exam-review">
      <h2 id="exam-review-title" className="text-title font-strong text-text">
        {t('questions.title')}
      </h2>
      <PillGroup<Review>
        label={t('questions.show')}
        options={REVIEWS.map((value) => ({ value, label: t(`exam.review.${value}`), count: pick(value).length }))}
        value={review}
        onChange={setReview}
        testId="exam-review-filter"
      />
      {shown.length === 0 ? <p className="py-2 text-body text-text-muted">{t(review === 'marked' ? 'exam.noneMarked' : 'exam.noneMissed')}</p> : null}
      <ol className="m-0 flex list-none flex-col p-0">
        {shown.map(({ item, n }) => (
          <ReviewLine key={item.questionId} item={item} n={n} question={questions.get(item.questionId) ?? null} />
        ))}
      </ol>
    </Card>
  )
}

function ReviewLine({ item, n, question }: { item: ExamItem; n: number; question: StudyQuestion | null }) {
  const { t } = useTranslation('study')
  return (
    <li className="flex max-w-[72ch] flex-col gap-2 border-t border-divider py-4 last:pb-0" data-testid="exam-review-line">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-label font-strong text-text-muted">
          <Figures text={t('exam.number', { n })} />
        </span>
        {item.picked === null ? <StatusChip kind="neutral" size="sm" label={t('exam.open')} /> : <ResultChip right={item.right === true} size="sm" />}
      </div>
      {question ? (
        <>
          <p className="text-body font-strong text-pretty text-text">{question.prompt}</p>
          {question.figure ? <QuestionFigure figure={question.figure} className="max-w-xs" /> : null}
          <dl className={cn('m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-body', EVEN_FIGURES)}>
            {item.picked !== null && !item.right ? (
              <>
                <dt className="text-text-muted">{t('session.yourAnswer')}</dt>
                <dd className="m-0 text-text">
                  <Figures text={item.picked} />
                </dd>
              </>
            ) : null}
            <dt className="text-text-muted">{t('session.rightAnswer')}</dt>
            <dd className="m-0 font-strong text-text">
              <Figures text={question.answer} />
            </dd>
          </dl>
          {question.explanation ? (
            <p className="text-body whitespace-pre-line text-text-muted">
              <Figures text={question.explanation} />
            </p>
          ) : null}
          {question.reference ? <p className="text-label text-text-muted">{question.reference}</p> : null}
        </>
      ) : (
        <p className="text-body text-text-muted">{t('exam.questionGone')}</p>
      )}
    </li>
  )
}
