import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Figures, ListGroup, ListItem } from '@/design/components'
import { Timer } from '@/design/icons'
import { type StudyExam, examScore, runningExam } from '@/domain/studyExam'
import { formatYmd } from '@/lib/dates'

import { useExamName } from './format'
import { EXAM_BASE, EXAM_RUN_PATH } from './model'
import { PassedChip } from './parts'

/** The way in from the exam study screen: the exam that runs, the last result, or what a mock exam is. */
export function ExamEntry({ exams, className }: { exams: readonly StudyExam[]; className?: string }) {
  const { t, i18n } = useTranslation('study')
  const navigate = useNavigate()
  const name = useExamName()
  const running = runningExam(exams)
  const last = exams.find((e) => e.finishedAt !== null)
  const score = last ? examScore(last) : null
  const text = running
    ? t('exam.entryRunning', { name: name(running), done: running.items.filter((i) => i.picked !== null).length, total: running.items.length })
    : last && score
      ? t('exam.entryLast', { name: name(last), percent: score.percent })
      : t('exam.entryNew')
  return (
    <ListGroup label={t('exam.title')} className={className}>
      <ListItem
        leadingIcon={Timer}
        title={t(running ? 'exam.entryContinue' : 'exam.title')}
        supporting={
          <>
            <Figures text={text} />
            {!running && last ? <span className="numerals block">{formatYmd(last.day, i18n.language)}</span> : null}
          </>
        }
        trailing={!running && score ? <PassedChip passed={score.passed} size="sm" /> : undefined}
        chevron
        onSelect={() => void navigate(running ? EXAM_RUN_PATH : EXAM_BASE)}
        data-testid="study-exam"
        data-state={running ? 'running' : last ? 'done' : 'new'}
      />
    </ListGroup>
  )
}
