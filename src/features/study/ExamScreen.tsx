import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, Card, CardHeader, CardTitle, Figures, HeroCard, ListGroup, ListItem, PageContainer, PillGroup, RadioCardGroup, SelectField, toast } from '@/design/components'
import { shipDateAt } from '@/domain/jobOrders'
import { STUDY_CATEGORIES, type StudyCategory } from '@/domain/study'
import { EXAM_KINDS, type ExamKind, PASS_MARK_OPTIONS, type StudyExam, composeExam, examMinutes, examPool, examScore, runningExam } from '@/domain/studyExam'
import { useMinuteClock } from '@/features/home/useClock'
import { formatYmd } from '@/lib/dates'

import { ExamChart } from './ExamChart'
import { clockText, useExamName } from './format'
import { EXAM_RUN_PATH, examPath } from './model'
import { PassedChip } from './parts'
import { StudyFallback } from './StudyFallback'
import { useTimeLeft, useTimeUp } from './useExamClock'
import { type StudyApi, type StudyData, useStudyData } from './useStudyData'

/** Results drawn at once. */
const PAGE = 10

/** Mock exams (`/study/exam`): set up a paper, or go on with the one that runs, beside the results so far. */
export default function ExamScreen() {
  const { settings } = useSettings()
  const today = shipDateAt(useMinuteClock(), settings.time.zoneOffsetMinutes)
  const api = useStudyData(today)
  if (api.load.state !== 'ready' || !api.load.data.person) return <StudyFallback api={api} />
  const { data } = api.load
  const running = runningExam(data.exams)
  return (
    <PageContainer variant="wide" className="items-start gap-4 medium:gap-5" data-testid="exam-home">
      {running ? <RunningExam exam={running} onTimeUp={api.reload} /> : <SetUp api={api} data={data} />}
      <Results exams={data.exams.filter((e) => e.finishedAt !== null)} />
    </PageContainer>
  )
}

function RunningExam({ exam, onTimeUp }: { exam: StudyExam; onTimeUp: () => void }) {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  const name = useExamName()
  const left = useTimeLeft(exam)
  useTimeUp(exam, onTimeUp)
  return (
    <HeroCard aria-labelledby="exam-running-title" data-testid="exam-running">
      <h2 id="exam-running-title" className="text-title font-strong">
        {t('exam.running', { name: name(exam) })}
      </h2>
      <div role="timer" aria-label={t('exam.left', { time: clockText(left) })} className="mt-3 flex flex-col-reverse">
        <span aria-hidden className="text-body font-strong text-on-hero-muted">
          {t('exam.timeLeft')}
        </span>
        <span aria-hidden className="numerals-display text-numeral-xl">
          {clockText(left)}
        </span>
      </div>
      <p className="mt-3 text-body text-on-hero-muted">
        <Figures text={t('exam.answeredOf', { done: exam.items.filter((i) => i.picked !== null).length, total: exam.items.length })} />
      </p>
      <Button variant="on-hero" className="mt-4 w-full medium:w-auto" onClick={() => void navigate(EXAM_RUN_PATH)} data-testid="exam-continue">
        {t('exam.continue')}
      </Button>
    </HeroCard>
  )
}

function SetUp({ api, data }: { api: StudyApi; data: StudyData }) {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  const { settings, patchSetting } = useSettings()
  const { examPass } = settings.study
  const [kind, setKind] = useState<ExamKind>('full')
  const [category, setCategory] = useState<StudyCategory>('navigation')
  const [busy, setBusy] = useState(false)
  const { questions, states } = data
  const counts = useMemo(() => {
    const pool = examPool(questions, states)
    return Object.fromEntries(EXAM_KINDS.map((k) => [k, composeExam(pool, k, category, [], 0).length])) as Record<ExamKind, number>
  }, [questions, states, category])

  const fail = (err: unknown, source: string): void => {
    reportError(err, { source })
    void haptics.error()
    toast({ message: t('saveFailed'), kind: 'error' })
  }
  const start = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      if (await api.startExam(kind, kind === 'subject' ? category : null, examPass)) void navigate(EXAM_RUN_PATH)
    } catch (err) {
      fail(err, 'study.examStart')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section" aria-labelledby="exam-setup-title" className="flex min-w-0 flex-col gap-5" data-testid="exam-setup">
      <CardHeader>
        <CardTitle id="exam-setup-title" as="h2">
          {t('exam.setUp')}
        </CardTitle>
      </CardHeader>
      <RadioCardGroup<ExamKind>
        label={t('exam.setUp')}
        value={kind}
        onChange={setKind}
        options={EXAM_KINDS.map((k) => ({ value: k, title: t(`exam.name.${k}`), description: <Figures text={t(`exam.kindBody.${k}`, { count: counts[k], minutes: examMinutes(counts[k]) })} /> }))}
      />
      {kind === 'subject' ? <SelectField<StudyCategory> label={t('questions.subject')} value={category} onChange={setCategory} options={STUDY_CATEGORIES.map((c) => ({ value: c, label: t(`category.${c}`) }))} /> : null}
      <div className="flex flex-col gap-1">
        <span id="exam-pass-label" className="text-label font-strong text-text-muted">
          {t('exam.passMark')}
        </span>
        <PillGroup
          labelledBy="exam-pass-label"
          label={t('exam.passMark')}
          options={PASS_MARK_OPTIONS.map((n) => ({ value: String(n), label: t('exam.percent', { percent: n }) }))}
          value={String(examPass)}
          onChange={(value) => void patchSetting('study', { examPass: Number(value) }).catch((err: unknown) => fail(err, 'study.examPass'))}
          testId="exam-pass"
        />
        <p className="mt-1 max-w-[60ch] text-label text-text-muted">{t('exam.passHint')}</p>
      </div>
      <p className="max-w-[60ch] border-t border-divider pt-4 text-body text-text-muted">{t(counts[kind] > 0 ? 'exam.clockNote' : 'exam.noQuestions')}</p>
      <div className="-mt-1 flex">
        <Button variant="primary" onClick={() => void start()} disabled={counts[kind] === 0} loading={busy} className="w-full medium:w-auto medium:min-w-44" data-testid="exam-start">
          {t('exam.start')}
        </Button>
      </div>
    </Card>
  )
}

function Results({ exams }: { exams: readonly StudyExam[] }) {
  const { t, i18n } = useTranslation('study')
  const navigate = useNavigate()
  const name = useExamName()
  const [rows, setRows] = useState(PAGE)
  return (
    <div className="flex min-w-0 flex-col gap-4 medium:gap-5">
      <Card as="section" aria-labelledby="exam-results-title" className="flex flex-col gap-3" data-testid="exam-results">
        <CardHeader>
          <CardTitle id="exam-results-title" as="h2">
            {t('exam.resultsTitle')}
          </CardTitle>
        </CardHeader>
        {exams.length === 0 ? <p className="max-w-[60ch] text-body text-text-muted">{t('exam.noResults')}</p> : <ExamChart exams={exams} />}
      </Card>
      {exams.length > 0 ? (
        <ListGroup label={t('exam.resultsTitle')} inset={false}>
          {exams.slice(0, rows).map((exam) => {
            const score = examScore(exam)
            return (
              <ListItem
                key={exam.id}
                title={name(exam)}
                supporting={
                  <>
                    <span className="numerals block">{formatYmd(exam.day, i18n.language)}</span>
                    <span className="block">
                      <Figures text={t('exam.rowScore', { percent: score.percent, right: score.right, total: score.total })} />
                    </span>
                  </>
                }
                trailing={<PassedChip passed={score.passed} size="sm" />}
                chevron
                onSelect={() => void navigate(examPath(exam.id))}
                data-testid="exam-row"
              />
            )
          })}
        </ListGroup>
      ) : null}
      {exams.length > rows ? (
        <div>
          <Button variant="tonal" onClick={() => setRows((n) => n + PAGE)}>
            {t('questions.more', { count: Math.min(PAGE, exams.length - rows) })}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
