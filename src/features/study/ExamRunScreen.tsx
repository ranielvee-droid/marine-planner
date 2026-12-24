import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useSettings } from '@/app/providers'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, Card, Dialog, EmptyState, PageContainer, ProgressBar, Sheet, toast } from '@/design/components'
import { cn } from '@/design/cn'
import { Bookmark, BookmarkCheck, ClipboardCheck, LayoutGrid } from '@/design/icons'
import { shipDateAt } from '@/domain/jobOrders'
import { choicesOf } from '@/domain/study'
import { type ExamItem, type StudyExam, runningExam } from '@/domain/studyExam'
import { useMinHeight } from '@/lib/layout'

import { Choices } from './Choices'
import { ExamMap, type PaperLine } from './ExamMap'
import { ExamTimer, ExamTimeSpoken } from './ExamTimer'
import { ACTION_BAR, CHOICES_TWO_COLUMNS } from './format'
import { EXAM_BASE, examPath } from './model'
import { QuestionFigure } from './parts'
import { StudyFallback } from './StudyFallback'
import { useTimeUp } from './useExamClock'
import { type StudyApi, type StudyData, useStudyData } from './useStudyData'

/** The exam that runs (`/study/exam/run`). It can be left and opened again; the clock goes on. */
export default function ExamRunScreen() {
  const { settings } = useSettings()
  // The ship's date on opening: midnight must not read the paper again while it is being answered.
  const [today] = useState(() => shipDateAt(Date.now(), settings.time.zoneOffsetMinutes))
  const api = useStudyData(today)
  if (api.load.state !== 'ready' || !api.load.data.person) return <StudyFallback api={api} />
  const exam = runningExam(api.load.data.exams)
  return exam ? <Run key={exam.id} api={api} data={api.load.data} exam={exam} /> : <NoneRunning />
}

function Run({ api, data, exam }: { api: StudyApi; data: StudyData; exam: StudyExam }) {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  const single = usePanelCapacity() === 1
  // A small phone held sideways has no room for a bar above the question: the clock joins the buttons below it.
  const short = !useMinHeight(500)
  const questions = useMemo(() => new Map(data.questions.map((q) => [q.id, q])), [data.questions])
  // An own question that was deleted meanwhile is left out.
  const paper = useMemo<PaperLine[]>(
    () =>
      exam.items.flatMap((item, index) => {
        const question = questions.get(item.questionId)
        return question ? [{ item, index, question }] : []
      }),
    [exam.items, questions],
  )
  const [at, setAt] = useState(() => Math.max(0, paper.findIndex((line) => line.item.picked === null)))
  const [overview, setOverview] = useState(false)
  const [asking, setAsking] = useState<'handIn' | 'cancel' | null>(null)
  const [timeUp, setTimeUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const promptRef = useRef<HTMLHeadingElement>(null)

  const answered = paper.filter((line) => line.item.picked !== null).length
  const marked = paper.filter((line) => line.item.marked).length
  const open = paper.length - answered

  const fail = (err: unknown, source: string): void => {
    reportError(err, { source })
    void haptics.error()
    toast({ message: t('saveFailed'), kind: 'error' })
  }
  const handIn = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      const { id } = await api.handInExam(exam.id)
      void haptics.success()
      void navigate(examPath(id), { replace: true })
    } catch (err) {
      fail(err, 'study.examHandIn')
      setBusy(false)
    }
  }
  const cancel = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await api.removeExam(exam.id)
      void navigate(EXAM_BASE, { replace: true })
    } catch (err) {
      fail(err, 'study.examCancel')
      setBusy(false)
    }
  }
  useTimeUp(exam, () => {
    setTimeUp(true)
    setAsking(null)
    setOverview(false)
    void handIn()
  })

  // Another question starts at its text.
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) {
      moved.current = true
      return
    }
    const heading = promptRef.current
    heading?.focus({ preventScroll: true })
    for (const scroller of [heading?.closest('[data-panel]'), heading?.closest('main')]) scroller?.scrollTo?.({ top: 0 })
  }, [at])

  if (timeUp) {
    return (
      <PageContainer data-testid="exam-time-up">
        <EmptyState
          icon={ClipboardCheck}
          title={t('exam.timeUpTitle')}
          body={t('exam.timeUpBody')}
          action={
            <Button variant="primary" onClick={() => void handIn()} loading={busy}>
              {t('exam.seeResult')}
            </Button>
          }
        />
      </PageContainer>
    )
  }

  const line = paper[at]
  if (!line) return <NoneRunning />
  const { item, question } = line
  const last = at === paper.length - 1
  const change = (part: Partial<Pick<ExamItem, 'picked' | 'marked'>>): void => {
    api.answerExam(exam.id, line.index, part).catch((err: unknown) => fail(err, 'study.examAnswer'))
  }
  const go = (to: number): void => {
    setOverview(false)
    setAt(to)
  }
  const ask = (what: 'handIn' | 'cancel') => () => {
    setOverview(false)
    setAsking(what)
  }

  const progress = <ProgressBar value={answered} max={paper.length} label={t('exam.progress')} valueText={t('exam.answeredOf', { done: answered, total: paper.length })} />
  const cancelButton = (
    <Button variant="danger-ghost" flush onClick={ask('cancel')} data-testid="exam-cancel">
      {t('exam.cancel')}
    </Button>
  )

  const overviewButton = (
    <Button variant="tonal" leadingIcon={LayoutGrid} aria-label={t('exam.openOverview', { n: at + 1, total: paper.length })} onClick={() => setOverview(true)} data-testid="exam-overview">
      <span className="numerals">{t('exam.positionShort', { n: at + 1, total: paper.length })}</span>
    </Button>
  )

  const questionPanel = (
    <PageContainer variant="form" className={cn('flex flex-col gap-4 pb-0 medium:pb-0', 'min-h-full', single && !short && 'pt-0 medium:pt-0')} data-testid="exam-run" data-question={question.id}>
      {single && !short ? (
        // The clock stays in view while a long question scrolls.
        <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-3 border-b border-divider bg-bg px-4 py-2 medium:-mx-6 medium:px-6">
          <ExamTimer exam={exam} as="chip" />
          {overviewButton}
        </div>
      ) : null}
      <Card as="section" aria-labelledby="exam-prompt" className="flex flex-col gap-4">
        <div className="flex min-h-12 items-center justify-between gap-3">
          <p className="flex flex-wrap gap-x-3 text-label text-text-muted">
            {single ? null : <span className="font-strong whitespace-nowrap text-text">{t('exam.position', { n: at + 1, total: paper.length })}</span>}
            <span>{t(`category.${question.category}`)}</span>
          </p>
          <Button variant={item.marked ? 'tonal' : 'ghost'} leadingIcon={item.marked ? BookmarkCheck : Bookmark} aria-pressed={item.marked} onClick={() => change({ marked: !item.marked })} className="-my-1 -mr-2 shrink-0" data-testid="exam-mark">
            {t('exam.mark')}
          </Button>
        </div>
        {/* The drawing stands beside the choices where the card has room for both; the window says little about that. */}
        <div className="@container">
          <div className={cn('flex flex-col gap-4', question.figure && '@xl:flex-row-reverse @xl:items-start @xl:gap-6')}>
            {question.figure ? <QuestionFigure figure={question.figure} className="@xl:w-64 @xl:shrink-0" /> : null}
            <div className="flex min-w-0 flex-1 flex-col gap-4">
              <h2 id="exam-prompt" ref={promptRef} tabIndex={-1} className="max-w-[48ch] text-title font-strong text-pretty text-text outline-none">
                {question.prompt}
              </h2>
              <Choices
                key={question.id}
                labelledBy="exam-prompt"
                choices={choicesOf(question, exam.seed)}
                picked={item.picked}
                onPick={(picked) => (picked === item.picked ? undefined : change({ picked }))}
                className={question.figure ? undefined : CHOICES_TWO_COLUMNS}
              />
            </div>
          </div>
        </div>
      </Card>
      <div className={ACTION_BAR} data-testid="exam-actions">
        <Button variant="primary" onClick={last ? ask('handIn') : () => go(at + 1)} className={cn('flex-1 medium:flex-none', short ? 'min-w-24' : 'min-w-36')} data-testid={last ? 'exam-finish' : 'exam-next'}>
          {t(last ? 'exam.handIn' : 'exam.next')}
        </Button>
        <Button variant="secondary" onClick={() => go(at - 1)} disabled={at === 0} className={cn('flex-1 medium:flex-none', short ? 'min-w-20' : 'min-w-28')} data-testid="exam-previous">
          {t('exam.previous')}
        </Button>
        {single && short ? (
          <>
            {overviewButton}
            <ExamTimer exam={exam} as="chip" size="md" className="mr-auto" />
          </>
        ) : null}
      </div>
    </PageContainer>
  )

  const overviewPanel = (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="exam-panel">
      <Card as="section" aria-label={t('exam.timeLeft')} className="flex flex-col gap-4">
        <ExamTimer exam={exam} as="panel" />
        {progress}
        <Button variant="secondary" onClick={ask('handIn')} fullWidth data-testid="exam-hand-in">
          {t('exam.handIn')}
        </Button>
      </Card>
      <Card as="section" aria-label={t('exam.overview')}>
        <ExamMap paper={paper} at={at} onGo={go} />
      </Card>
      <div className="flex pl-6">{cancelButton}</div>
    </PageContainer>
  )

  return (
    <>
      <ExamTimeSpoken exam={exam} />
      <PanelLayout list={single ? undefined : overviewPanel} detail={questionPanel} compactPanel="detail" className={single ? 'min-h-full [&>section]:flex [&>section]:grow [&>section]:flex-col [&>section>*]:grow' : undefined} />
      <Sheet
        open={overview}
        onClose={() => setOverview(false)}
        title={t('exam.overview')}
        actions={
          <Button variant="primary" onClick={ask('handIn')} fullWidth data-testid="exam-hand-in">
            {t('exam.handIn')}
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          {progress}
          <ExamMap paper={paper} at={at} onGo={go} />
          <div className="flex">{cancelButton}</div>
        </div>
      </Sheet>
      <Dialog
        open={asking === 'handIn'}
        onClose={() => setAsking(null)}
        role="alertdialog"
        title={t('exam.handInTitle')}
        description={[open > 0 ? t('exam.handInOpen', { count: open }) : t('exam.handInAll'), marked > 0 ? t('exam.handInMarked', { count: marked }) : null, t('exam.handInNote')].filter(Boolean).join(' ')}
        actions={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking(null)} className="mr-auto">
              {t('exam.goOn')}
            </Button>
            <Button variant="primary" loading={busy} onClick={() => void handIn()} data-testid="exam-hand-in-confirm">
              {t('exam.handIn')}
            </Button>
          </>
        }
      />
      <Dialog
        open={asking === 'cancel'}
        onClose={() => setAsking(null)}
        role="alertdialog"
        title={t('exam.cancelTitle')}
        description={t('exam.cancelBody')}
        actions={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking(null)} className="mr-auto">
              {t('exam.goOn')}
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void cancel()} data-testid="exam-cancel-confirm">
              {t('exam.cancel')}
            </Button>
          </>
        }
      />
    </>
  )
}

function NoneRunning() {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  return (
    <PageContainer data-testid="exam-none">
      <EmptyState
        icon={ClipboardCheck}
        title={t('exam.noneTitle')}
        body={t('exam.noneBody')}
        action={
          <Button variant="tonal" onClick={() => void navigate(EXAM_BASE, { replace: true })}>
            {t('exam.toExams')}
          </Button>
        }
      />
    </PageContainer>
  )
}
