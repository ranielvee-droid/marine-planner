import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { type StudyExam, examScore } from '@/domain/studyExam'
import { formatYmd } from '@/lib/dates'

import { useExamName } from './format'
import { LegendItem } from './parts'
import { usePlotPick } from './usePlotPick'

/** Exams in the chart; older ones stay in the list. */
export const CHART_EXAMS = 10

/**
 * The last results in the order they were taken, each with the pass mark it was measured against. Point at one, tap
 * it or use the arrow keys to read it in the line above; the same figures are in a table for screen readers.
 */
export function ExamChart({ exams }: { exams: readonly StudyExam[] }) {
  const { t, i18n } = useTranslation('study')
  const name = useExamName()
  const lines = exams.slice(0, CHART_EXAMS).reverse().map((exam) => ({ exam, ...examScore(exam) }))
  const { picked, plotProps } = usePlotPick(lines.length)
  const line = picked === null ? null : (lines[picked] ?? null)
  const date = (exam: StudyExam): string => formatYmd(exam.day, i18n.language)
  const first = lines[0]
  const last = lines[lines.length - 1]
  if (!first || !last) return null
  return (
    <figure className="m-0 flex flex-col gap-3" data-testid="exam-chart">
      <figcaption className="flex flex-col gap-1">
        <span className="text-body font-strong text-text [&_.numerals]:[font-weight:inherit]" aria-live="polite" data-testid="exam-chart-line">
          {line ? (
            <>
              {name(line.exam)}, <span className="numerals">{date(line.exam)}</span>
            </>
          ) : (
            t('exam.chartAll', { count: lines.length })
          )}
        </span>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <LegendItem fill="bg-chart-strong" label={line ? t('exam.chartScore', { percent: line.percent }) : t('exam.score')} />
          <span className="inline-flex items-center gap-1.5 text-label text-text-muted">
            <span aria-hidden className="h-0.5 w-4 shrink-0 bg-text" />
            {line ? t('exam.chartPass', { percent: line.exam.passMark }) : t('exam.passMark')}
          </span>
        </span>
      </figcaption>
      <div className="flex gap-2">
        <div aria-hidden className="numerals relative h-36 w-7 shrink-0 text-right text-caption text-text-muted">
          {[100, 50, 0].map((n) => (
            <span key={n} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - n}%` }}>
              {n}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div role="group" aria-label={t('exam.chartLabel', { count: lines.length })} {...plotProps} className="relative flex h-36 cursor-pointer touch-pan-y border-t border-b border-t-divider border-b-edge" data-testid="exam-chart-plot">
            <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-divider" />
            {lines.map(({ exam, percent, passed }, i) => (
              <div key={exam.id} className={cn('relative flex h-full min-w-0 flex-1 items-end justify-center px-1', picked === i && 'bg-state-pressed')}>
                {/* The line lies just under its mark, and a pass always shows above it, even at the mark itself. */}
                <div className="w-full max-w-8 rounded-t-[4px] bg-chart-strong" style={{ height: `${percent}%`, minHeight: passed ? `calc(${exam.passMark}% + 3px)` : 3 }} />
                <span aria-hidden className="absolute inset-x-0.5 box-content h-0.5 border-b-2 border-surface bg-text" style={{ top: `${100 - exam.passMark}%` }} />
              </div>
            ))}
          </div>
          <div aria-hidden className="numerals mt-1.5 flex justify-between gap-3 text-caption text-text-muted">
            <span>{date(first.exam)}</span>
            {last.exam.day !== first.exam.day ? <span>{date(last.exam)}</span> : null}
          </div>
        </div>
      </div>
      {/* The frame is hidden, not the table: a table does not shrink below its text and would widen a phone. */}
      <div className="visually-hidden">
        <table>
          <caption>{t('exam.resultsTitle')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('chart.day')}</th>
              <th scope="col">{t('exam.title')}</th>
              <th scope="col">{t('exam.score')}</th>
              <th scope="col">{t('exam.passMark')}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map(({ exam, percent }) => (
              <tr key={exam.id}>
                <th scope="row">{date(exam)}</th>
                <td>{name(exam)}</td>
                <td>{percent}</td>
                <td>{exam.passMark}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
