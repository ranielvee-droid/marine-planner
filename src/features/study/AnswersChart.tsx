import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import type { DayTotal } from '@/domain/study'
import { formatYmd } from '@/lib/dates'

import { scaleTop } from './format'
import { LegendItem } from './parts'

/**
 * Answers per day: right at the bottom, wrong on top. Point at a day, tap it or use the arrow keys to read its
 * figures in the line above; the same figures are in a table for screen readers.
 */
export function AnswersChart({ totals }: { totals: readonly DayTotal[] }) {
  const { t, i18n } = useTranslation('study')
  const [picked, setPicked] = useState<number | null>(null)
  const sum = totals.reduce((a, d) => ({ right: a.right + d.right, wrong: a.wrong + d.wrong }), { right: 0, wrong: 0 })
  const top = scaleTop(Math.max(0, ...totals.map((d) => d.right + d.wrong)))
  const day = picked === null ? null : (totals[picked] ?? null)
  const shown = day ?? sum
  const date = (ymd: string): string => formatYmd(ymd, i18n.language)

  const pick = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0) return
    setPicked(Math.max(0, Math.min(totals.length - 1, Math.floor(((event.clientX - box.left) / box.width) * totals.length))))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const last = totals.length - 1
    const step = { ArrowLeft: Math.max(0, (picked ?? last + 1) - 1), ArrowRight: Math.min(last, (picked ?? last - 1) + 1), Home: 0, End: last }[event.key]
    if (event.key === 'Escape') setPicked(null)
    if (step === undefined) return
    event.preventDefault()
    setPicked(step)
  }

  return (
    <figure className="m-0 flex flex-col gap-3" data-testid="study-chart">
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="min-w-[8.5rem] text-body font-strong text-text" data-testid="study-chart-day" aria-live="polite">
          <span className="numerals">{day ? date(day.day) : t('chart.all', { count: totals.length })}</span>
        </span>
        <LegendItem fill="bg-chart-strong" label={t('chart.right', { count: shown.right })} />
        <LegendItem fill="bg-chart-soft" label={t('chart.wrong', { count: shown.wrong })} />
      </figcaption>
      <div className="flex gap-2">
        <div aria-hidden className="numerals flex h-32 w-5 shrink-0 flex-col justify-between text-right text-caption text-text-muted">
          <span className="-mt-2">{top}</span>
          <span className="-mb-2">0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div
            role="group"
            tabIndex={0}
            aria-label={t('chart.label', { count: totals.length, right: sum.right, wrong: sum.wrong })}
            onPointerDown={pick}
            onPointerMove={(e) => (e.pointerType === 'mouse' ? pick(e) : undefined)}
            onPointerLeave={(e) => (e.pointerType === 'mouse' ? setPicked(null) : undefined)}
            onKeyDown={onKeyDown}
            className="flex h-32 cursor-pointer touch-pan-y border-t border-b border-t-divider border-b-edge"
            data-testid="study-chart-plot"
          >
            {totals.map((d, i) => (
              <div key={d.day} data-day={d.day} className={cn('flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5 px-0.5', picked === i && 'bg-state-pressed')}>
                {d.wrong > 0 ? <div className="w-full max-w-5 shrink-0 rounded-t-[4px] bg-chart-soft" style={{ height: `calc(${(d.wrong / top) * 100}% - ${d.right > 0 ? 2 : 0}px)`, minHeight: 3 }} /> : null}
                {d.right > 0 ? <div className={cn('w-full max-w-5 shrink-0 bg-chart-strong', d.wrong === 0 && 'rounded-t-[4px]')} style={{ height: `${(d.right / top) * 100}%`, minHeight: 3 }} /> : null}
              </div>
            ))}
          </div>
          <div aria-hidden className="numerals mt-1.5 flex justify-between text-caption text-text-muted">
            <span>{totals[0] ? date(totals[0].day) : ''}</span>
            <span>{t('chart.today')}</span>
          </div>
        </div>
      </div>
      {/* The caption line above has a table's figures one day at a time; this is the whole table. */}
      <table className="visually-hidden">
        <caption>{t('chart.title')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('chart.day')}</th>
            <th scope="col">{t('session.right')}</th>
            <th scope="col">{t('session.wrong')}</th>
          </tr>
        </thead>
        <tbody>
          {totals.map((d) => (
            <tr key={d.day}>
              <th scope="row">{date(d.day)}</th>
              <td>{d.right}</td>
              <td>{d.wrong}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
