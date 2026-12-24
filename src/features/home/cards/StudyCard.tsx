import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useSettings } from '@/app/providers'
import { Button, Card, CardHeader, CardTitle, Figures, InlineNotice, Readout, Skeleton, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { GraduationCap, RotateCcw, Timer } from '@/design/icons'
import { shipDateAt } from '@/domain/jobOrders'
import { planToday } from '@/domain/study'
import { runningExam } from '@/domain/studyExam'
import { useExamName } from '@/features/study/format'
import { EXAM_RUN_PATH, STUDY_BASE } from '@/features/study/model'
import { useStudyData } from '@/features/study/useStudyData'
import { formatYmd } from '@/lib/dates'

import { useMinuteClock } from '../useClock'

/** Exam study on Home: how many questions are left today, or when the next one returns. */
export const StudyCard = memo(function StudyCard({ className }: { className?: string }) {
  const { t, i18n } = useTranslation('study')
  const navigate = useNavigate()
  const name = useExamName()
  const { settings } = useSettings()
  const today = shipDateAt(useMinuteClock(), settings.time.zoneOffsetMinutes)
  const { load, reload } = useStudyData(today)
  const data = load.state === 'ready' ? load.data : null
  const { newPerDay } = settings.study
  const plan = useMemo(() => (data ? planToday(data.questions, data.states, today, newPerDay) : null), [data, today, newPerDay])
  if (load.state === 'loading') return <Skeleton height={176} className="rounded-card" />
  const open = (): void => void navigate(STUDY_BASE)
  const header = (
    <CardHeader>
      <CardTitle id="home-study-title" as="h2">
        {t('title')}
      </CardTitle>
    </CardHeader>
  )
  if (!data || !plan) {
    return (
      <Card as="section" aria-labelledby="home-study-title" data-testid="home-study" className={cn('flex flex-col gap-3', className)}>
        {header}
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={reload}>
              {t('retry')}
            </Button>
          }
        >
          {t('loadError')}
        </InlineNotice>
      </Card>
    )
  }
  const exam = runningExam(data.exams)
  if (exam) {
    return (
      <Card as="section" interactive onClick={() => void navigate(EXAM_RUN_PATH)} aria-labelledby="home-study-title" data-testid="home-study" data-state="exam" className={className}>
        <div className="flex flex-col items-start gap-3">
          <div className="self-stretch">{header}</div>
          <Tag icon={Timer} label={t('exam.entryContinue')} />
          <p className="text-body text-text-muted">
            <Figures text={t('exam.entryRunning', { name: name(exam), done: exam.items.filter((i) => i.picked !== null).length, total: exam.items.length })} />
          </p>
        </div>
      </Card>
    )
  }
  const started = [...data.states.values()].some((s) => s.asked > 0)
  if (!started) {
    return (
      <Card as="section" aria-labelledby="home-study-title" data-testid="home-study" data-state="start" className={cn('flex flex-col gap-3', className)}>
        {header}
        <p className="text-body text-text-muted">
          <Figures text={t('home.start', { count: data.questions.length })} />
        </p>
        <div>
          <Button variant="tonal" leadingIcon={GraduationCap} onClick={open} data-testid="home-study-open">
            {t('home.open')}
          </Button>
        </div>
      </Card>
    )
  }
  const left = plan.due.length + plan.fresh.length
  return (
    <Card as="section" interactive onClick={open} aria-labelledby="home-study-title" data-testid="home-study" data-state={left > 0 ? 'open' : 'done'} className={className}>
      <div className="flex flex-col gap-3">
        {header}
        {left > 0 ? (
          <>
            <Readout size="l" value={left} label={t('today.left', { count: left })} />
            <p className="text-label text-text-muted">
              <Figures text={t('home.mix', { due: plan.due.length, fresh: plan.fresh.length })} />
            </p>
          </>
        ) : (
          <p className="text-body text-text">
            <span className="font-strong">{t(data.answers.some((a) => a.day === today) ? 'today.done' : 'today.nothing')}. </span>
            <Figures text={plan.nextDue ? t('today.next', { date: formatYmd(plan.nextDue, i18n.language) }) : t('today.noNext')} />
          </p>
        )}
      </div>
    </Card>
  )
})
