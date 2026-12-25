import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { Segmented, Slider, StatusChip, Toggle } from '@/design/components'
import { PlayerBar } from '@/features/colregs/scene/PlayerBar'
import { usePlayer } from '@/features/colregs/scene/usePlayer'
import { formatBearing } from '@/lib/astro/angles'
import { playEnd } from '@/lib/bridge/cpa'

import { ParsedField } from '../components/fields'
import { FieldRow, FormGroup } from '../components/inputs'
import { NumField } from '../components/NumField'
import { ResultPanel } from '../components/result'
import { ToolLayout } from '../components/ToolLayout'
import { useDebounced, useNavSettings } from '../hooks'
import { DEMO, isDemo } from '../model'
import { parseBearing, parseNumber } from '../parse'
import { Picture } from '../pictures/Picture'
import { RelativePlot } from '../pictures/RelativePlot'
import { computeCpa, LIMITS, type CpaForm } from '../toolCalc'
import { resultState } from '../working'

export default function CpaTool() {
  const { t } = useTranslation('navigation')
  const { nav, remember } = useNavSettings()
  const location = useLocation()
  const [demo] = useState(() => isDemo(location.search))
  const D = DEMO.cpa
  const [f, setF] = useState(() => {
    const limit = nav.minCpaNm === null ? '' : String(nav.minCpaNm)
    return demo
      ? { course: D.course, speed: D.speed, range1: D.range1, bearing1: D.bearing1, range2: D.range2, bearing2: D.bearing2, interval: D.interval, limit: D.limit as string }
      : { course: '', speed: '', range1: '', bearing1: '', range2: '', bearing2: '', interval: '6', limit }
  })
  const set = (key: keyof typeof f) => (text: string) => setF((prev) => ({ ...prev, [key]: text }))
  const [trying, setTrying] = useState(demo)
  // A trial starts from the present course and speed; null until the officer moves a slider.
  const [newCourse, setNewCourse] = useState<number | null>(demo ? D.trialCourse : null)
  const [newSpeed, setNewSpeed] = useState<number | null>(null)
  const [after, setAfter] = useState('3')
  const own = parseBearing(f.course)
  const ownSpeed = parseNumber(f.speed, LIMITS.speed)
  const course = newCourse ?? (own.ok ? Math.round(own.value) % 360 : 0)
  const speed = newSpeed ?? (ownSpeed.ok ? ownSpeed.value : 0)
  const top = Math.max(20, Math.ceil(ownSpeed.ok ? ownSpeed.value : 0))
  const form = useDebounced<CpaForm>(useMemo(() => ({ ...f, trial: trying ? { course, speed, after } : null }), [f, trying, course, speed, after]), 80)
  const calc = useMemo(() => computeCpa(form), [form])
  const ready = calc.status === 'ready' ? calc : null
  const r = ready?.result
  const end = r ? playEnd(r) : 30
  const player = usePlayer({ end, rate: end / 12, step: Math.max(1, Math.round(end / 12)) })
  const [view, setView] = useState<'relative' | 'true'>('relative')

  const nm = (v: number): string => `${v.toFixed(2)} nm`
  const minutes = (v: number | null): string => (v === null ? t('cpa.steady') : v < 0 ? t('cpa.passed', { minutes: Math.abs(v).toFixed(0) }) : `${v.toFixed(1)} min`)
  const status = (range: number, m: number | null) => {
    if (m !== null && m < 0) return <StatusChip kind="info" label={t('cpa.opening')} />
    if (ready?.limit === null || !ready) return undefined
    return range < ready.limit ? <StatusChip kind="overdue" label={t('cpa.under')} /> : <StatusChip kind="ok" label={t('cpa.clear')} />
  }
  const aspect = r ? `${Math.round(Math.abs(r.aspect))}° ${t(r.aspect < 0 ? 'cpa.red' : 'cpa.green')}` : ''

  return (
    <ToolLayout
      pictures
      testId="nav-cpa"
      form={
        <>
          <FormGroup title={t('cpa.ownTitle')}>
            <FieldRow>
              <ParsedField label={t('cpa.course')} value={f.course} onChange={set('course')} parse={parseBearing} field="course" unit="°" testId="nav-course" />
              <NumField label={t('cpa.speed')} value={f.speed} onChange={set('speed')} limits={LIMITS.speed} unit="kn" testId="nav-speed" />
            </FieldRow>
          </FormGroup>
          <FormGroup title={t('cpa.plotsTitle')} description={t('cpa.plotsHint')}>
            <FieldRow>
              <NumField label={t('cpa.range1')} value={f.range1} onChange={set('range1')} limits={LIMITS.range} unit="nm" testId="nav-range1" />
              <ParsedField label={t('cpa.bearing1')} value={f.bearing1} onChange={set('bearing1')} parse={parseBearing} field="bearing" unit="°" testId="nav-bearing1" />
              <NumField label={t('cpa.range2')} value={f.range2} onChange={set('range2')} limits={LIMITS.range} unit="nm" testId="nav-range2" />
              <ParsedField label={t('cpa.bearing2')} value={f.bearing2} onChange={set('bearing2')} parse={parseBearing} field="bearing" unit="°" testId="nav-bearing2" />
              <NumField label={t('cpa.interval')} value={f.interval} onChange={set('interval')} limits={LIMITS.interval} unit="min" testId="nav-interval" />
              <NumField label={t('cpa.limit')} value={f.limit} onChange={set('limit')} limits={LIMITS.minCpa} unit="nm" hint={t('cpa.limitHint')} onCommit={(minCpaNm) => remember({ minCpaNm })} testId="nav-min-cpa" />
            </FieldRow>
          </FormGroup>
          <FormGroup title={t('cpa.trialTitle')}>
            <Toggle checked={trying} onChange={setTrying} label={t('cpa.try')} description={t('cpa.tryHint')} />
            {trying ? (
              <>
                <Slider label={t('cpa.newCourse')} min={0} max={359} value={course} onChange={setNewCourse} valueText={formatBearing(course, 0)} data-testid="nav-trial-course" />
                <Slider label={t('cpa.newSpeed')} min={0} max={top} step={0.5} value={speed} onChange={setNewSpeed} valueText={`${speed} kn`} data-testid="nav-trial-speed" />
                <NumField label={t('cpa.after')} value={after} onChange={setAfter} limits={LIMITS.after} unit="min" testId="nav-trial-after" />
              </>
            ) : null}
          </FormGroup>
        </>
      }
      result={
        <ResultPanel
          testId="nav-cpa-result"
          state={resultState(calc)}
          picture={
            ready && r ? (
              <>
          {r.trial ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-inner bg-accent-muted px-4 py-3" data-testid="nav-trial-result">
              <div>
                <p className="text-label font-strong text-text-muted">{t('cpa.trialResult')}</p>
                <p className="text-title font-strong text-text">
                  <span className="numerals">{nm(r.trial.range)}</span>, <span className="numerals">{minutes(r.trial.minutes)}</span>
                </p>
              </div>
              {status(r.trial.range, r.trial.minutes)}
            </div>
          ) : null}
              <Picture
              plain
            testId="nav-cpa-picture"
            title={t('cpa.plotTitle')}
            caption={t(view === 'relative' ? 'cpa.relativeCaption' : 'cpa.trueCaption')}
            controls={
              <>
                <Segmented
                  label={t('cpa.view')}
                  fullWidth
                  options={[
                    { value: 'relative', label: t('cpa.relative') },
                    { value: 'true', label: t('cpa.true') },
                  ]}
                  value={view}
                  onChange={setView}
                />
                <PlayerBar player={player} end={end} step={1} valueText={`${Math.round(player.at)} min`} ticks={r.now.minutes !== null && r.now.minutes > 0 && r.now.minutes < end ? [r.now.minutes] : undefined} />
              </>
            }
          >
            <RelativePlot result={r} own={ready.own} trial={ready.trial} interval={ready.interval} at={player.at} view={view} limit={ready.limit} words={{ label: t('cpa.plotLabel', { cpa: nm(r.now.range) }), n: t('fields.north'), first: '1', second: '2', cpa: 'CPA', trialCpa: t('cpa.newCpa'), ring: (v) => `${v.toFixed(v < 1 ? 2 : v % 1 ? 1 : 0)} nm` }} />
          </Picture>
              </>
            ) : undefined
          }
          value={r ? r.now.range.toFixed(2) : undefined}
          unit="nm"
          label={t('cpa.cpa')}
          status={r ? status(r.now.range, r.now.minutes) : undefined}
          meta={r ? t('cpa.meta', { time: minutes(r.now.minutes) }) : undefined}
          facts={
            r
              ? [
                  { id: 'tcpa', label: t('cpa.tcpa'), value: minutes(r.now.minutes), numeric: true },
                  { id: 'bearing', label: t('cpa.cpaBearing'), value: formatBearing(r.now.bearing, 0), numeric: true },
                  { id: 'target', label: t('cpa.target'), value: r.target.speed < 0.05 ? t('cpa.stopped') : `${formatBearing(r.target.course, 0)}, ${r.target.speed.toFixed(1)} kn`, numeric: true },
                  { id: 'aspect', label: t('cpa.aspect'), value: aspect },
                ]
              : undefined
          }
          warnings={r?.warnings}
          steps={ready?.working}
          data={r ? { cpa: r.now.range.toFixed(4), tcpa: r.now.minutes?.toFixed(2), 'target-course': r.target.course.toFixed(2), 'target-speed': r.target.speed.toFixed(2), 'trial-cpa': r.trial?.range.toFixed(4) } : undefined}
        >
          <p className="text-label text-text-muted">{t('cpa.note')}</p>
        </ResultPanel>
      }
    />
  )
}
