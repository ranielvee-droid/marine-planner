import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, Card, CardHeader, CardTitle, Figures, HeroCard, ListGroup, ListItem, PageContainer, PillGroup, Readout, toast } from '@/design/components'
import { BookOpen, History, Pencil } from '@/design/icons'
import { shipDateAt } from '@/domain/jobOrders'
import { KNOWN_STEP, NEW_PER_DAY_OPTIONS, STUDY_INTERVALS, type TodayPlan, categoryTotals, dayTotals, planToday } from '@/domain/study'
import type { Ymd } from '@/domain/types'
import { addDaysYmd } from '@/domain/ymd'
import { ColregsEntry } from '@/features/colregs/ColregsEntry'
import { useMinuteClock } from '@/features/home/useClock'
import { formatYmd } from '@/lib/dates'

import { AnswersChart } from './AnswersChart'
import { ExamEntry } from './ExamEntry'
import { CATEGORY_ICONS, MASTERY_FILL } from './format'
import { SESSION_PATH, practicePath, questionsPath, selectQuestions } from './model'
import { LegendItem, MasteryBar } from './parts'
import { StudyFallback } from './StudyFallback'
import { ANSWER_DAYS, type StudyData, useStudyData } from './useStudyData'

const CHART_DAYS = 14

/** Exam study (`/study`): what to do today, how each subject stands, the last two weeks, and all questions. */
export default function StudyScreen() {
  const { settings } = useSettings()
  const today = shipDateAt(useMinuteClock(), settings.time.zoneOffsetMinutes)
  const api = useStudyData(today)
  if (api.load.state !== 'ready' || !api.load.data.person) return <StudyFallback api={api} />
  return <Overview data={api.load.data} today={today} />
}

function Overview({ data, today }: { data: StudyData; today: Ymd }) {
  const { t, i18n } = useTranslation('study')
  const navigate = useNavigate()
  const { settings, patchSetting } = useSettings()
  const { newPerDay } = settings.study
  const { questions, states, answers } = data
  const plan = useMemo(() => planToday(questions, states, today, newPerDay), [questions, states, today, newPerDay])
  const subjects = useMemo(() => categoryTotals(questions, states, answers, addDaysYmd(today, 1 - ANSWER_DAYS) ?? today), [questions, states, answers, today])
  const totals = useMemo(() => dayTotals(answers, today, CHART_DAYS), [answers, today])
  const count = (filter: 'all' | 'weak' | 'own' | 'hidden'): number => selectQuestions(questions, states, { category: null, filter }).length
  const go = (path: string) => () => void navigate(path)

  const setNewPerDay = (value: string): void => {
    patchSetting('study', { newPerDay: Number(value) }).catch((err: unknown) => {
      reportError(err, { source: 'study.newPerDay' })
      void haptics.error()
      toast({ message: t('saveFailed'), kind: 'error' })
    })
  }

  return (
    <PageContainer variant="wide" className="items-start gap-4 medium:gap-5" data-testid="study">
      <TodayHero plan={plan} answeredToday={answers.some((a) => a.day === today)} language={i18n.language} onStart={go(SESSION_PATH)} onPractise={go(practicePath())} />

      <ExamEntry exams={data.exams} />
      <ColregsEntry />

      <Card as="section" aria-labelledby="study-subjects" padding="none" className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pt-5 pb-2">
          <h2 id="study-subjects" className="text-title font-strong text-text">
            {t('subjects.title')}
          </h2>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {(['known', 'learning', 'fresh'] as const).map((part) => (
              <LegendItem key={part} fill={MASTERY_FILL[part]} label={t(`subjects.${part}`)} />
            ))}
          </span>
        </div>
        <ListGroup variant="plain" label={t('subjects.title')}>
          {subjects.map((s) => (
            <ListItem
              key={s.category}
              leadingIcon={CATEGORY_ICONS[s.category]}
              title={t(`category.${s.category}`)}
              supporting={
                <span className="flex flex-col gap-1.5 pt-1">
                  <MasteryBar known={s.known} learning={s.learning} fresh={s.fresh} />
                  <Figures text={t('subjects.counts', { known: s.known, learning: s.learning, fresh: s.fresh })} />
                  {s.answered > 0 ? <Figures text={t('subjects.score', { right: s.right, total: s.answered, days: ANSWER_DAYS })} /> : null}
                </span>
              }
              chevron
              onSelect={go(questionsPath({ category: s.category }))}
              data-testid={`study-subject-${s.category}`}
            />
          ))}
        </ListGroup>
      </Card>

      <div className="flex min-w-0 flex-col gap-4 medium:gap-5">
        <Card as="section" aria-labelledby="study-chart-title" className="flex flex-col gap-3">
          <CardHeader>
            <CardTitle id="study-chart-title" as="h2">
              {t('chart.title')}
            </CardTitle>
          </CardHeader>
          {totals.some((d) => d.right + d.wrong > 0) ? <AnswersChart totals={totals} /> : <p className="text-body text-text-muted">{t('chart.empty')}</p>}
        </Card>

        <ListGroup label={t('questions.title')}>
          <ListItem leadingIcon={BookOpen} title={t('links.all')} supporting={<Figures text={t('links.allBody', { count: count('all') })} />} chevron onSelect={go(questionsPath())} data-testid="study-all" />
          <ListItem leadingIcon={History} title={t('links.weak')} supporting={<Figures text={t('links.weakBody', { count: count('weak') })} />} chevron onSelect={go(questionsPath({ filter: 'weak' }))} data-testid="study-weak" />
          <ListItem leadingIcon={Pencil} title={t('links.own')} supporting={<Figures text={t('links.ownBody', { count: count('own') })} />} chevron onSelect={go(questionsPath({ filter: 'own' }))} data-testid="study-own" />
        </ListGroup>

        <Card as="section" aria-labelledby="study-rules" className="flex flex-col gap-3">
          <CardHeader>
            <CardTitle id="study-rules" as="h2">
              {t('rules.title')}
            </CardTitle>
          </CardHeader>
          <p className="max-w-[60ch] text-body text-text-muted">
            <Figures text={t('rules.body', { days: STUDY_INTERVALS.slice(1, -1).join(', '), last: STUDY_INTERVALS[STUDY_INTERVALS.length - 1], known: KNOWN_STEP })} />
          </p>
          <div className="flex flex-col gap-1">
            <span id="study-new-label" className="text-label font-strong text-text-muted">
              {t('rules.newPerDay')}
            </span>
            <PillGroup
              labelledBy="study-new-label"
              label={t('rules.newPerDay')}
              options={NEW_PER_DAY_OPTIONS.map((n) => ({ value: String(n), label: n === 0 ? t('rules.none') : String(n) }))}
              value={String(newPerDay)}
              onChange={setNewPerDay}
              testId="study-new-per-day"
            />
          </div>
        </Card>
        <p className="max-w-[60ch] px-1 text-label text-text-muted">{t('source')}</p>
      </div>
    </PageContainer>
  )
}

interface TodayHeroProps {
  plan: TodayPlan
  answeredToday: boolean
  language: string
  onStart: () => void
  onPractise: () => void
}

/** The number of questions left today and the one button that starts them. */
function TodayHero({ plan, answeredToday, language, onStart, onPractise }: TodayHeroProps) {
  const { t } = useTranslation('study')
  const left = plan.due.length + plan.fresh.length
  if (left === 0) {
    return (
      <HeroCard className="col-span-full" aria-labelledby="study-hero-title" data-testid="study-hero" data-state="done">
        <h2 id="study-hero-title" className="text-headline font-figure-display">
          {t(answeredToday ? 'today.done' : 'today.nothing')}
        </h2>
        <p className="mt-1 max-w-[52ch] text-body text-on-hero-muted">
          <Figures text={plan.nextDue ? t('today.next', { date: formatYmd(plan.nextDue, language) }) : t('today.noNext')} />
        </p>
        <div className="mt-4">
          <Button variant="on-hero" onClick={onPractise} data-testid="study-practise">
            {t('today.practise')}
          </Button>
        </div>
      </HeroCard>
    )
  }
  return (
    <HeroCard className="col-span-full" aria-label={t('today.label')} data-testid="study-hero" data-state="open">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 medium:justify-start medium:gap-x-12">
        <Readout value={left} label={t('today.left', { count: left })} data-testid="study-left" />
        <dl className="m-0 flex gap-8">
          {[
            { id: 'due', label: t('today.repeat'), value: plan.due.length },
            { id: 'new', label: t('today.new'), value: plan.fresh.length },
          ].map((fact) => (
            <div key={fact.id} className="flex flex-col-reverse justify-end">
              <dt className="text-label text-on-hero-muted">{fact.label}</dt>
              <dd className="numerals m-0 text-title font-strong" data-testid={`study-${fact.id}`}>
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
        <Button variant="on-hero" onClick={onStart} className="w-full medium:ml-auto medium:w-auto medium:min-w-40" data-testid="study-start">
          {t(answeredToday ? 'today.continue' : 'today.start')}
        </Button>
      </div>
    </HeroCard>
  )
}
