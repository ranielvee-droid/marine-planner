import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { PlayerBar } from '@/features/colregs/scene/PlayerBar'
import { usePlayer } from '@/features/colregs/scene/usePlayer'
import { clock, cosineHeight } from '@/lib/bridge/tide'

import { ParsedField } from '../components/fields'
import { FieldRow, FormGroup } from '../components/inputs'
import { NumField } from '../components/NumField'
import { ResultPanel } from '../components/result'
import { ToolLayout } from '../components/ToolLayout'
import { useDebounced } from '../hooks'
import { DEMO, isDemo } from '../model'
import { parseClock } from '../parse'
import { Picture } from '../pictures/Picture'
import { TideCurve } from '../pictures/TideCurve'
import { computeTide, LIMITS, type TideForm } from '../toolCalc'
import { resultState } from '../working'

export default function TideTool() {
  const { t } = useTranslation('navigation')
  const location = useLocation()
  const [f, setF] = useState<TideForm>(() => (isDemo(location.search) ? { ...DEMO.tide } : { firstTime: '', firstHeight: '', secondTime: '', secondHeight: '', at: '', height: '' }))
  const set = (key: keyof TideForm) => (text: string) => setF((prev) => ({ ...prev, [key]: text }))
  const form = useDebounced(f)
  const calc = useMemo(() => computeTide(form), [form])
  const ready = calc.status === 'ready' ? calc : null
  const r = ready?.result
  const duration = r?.duration ?? 360
  const player = usePlayer({ end: duration, rate: duration / 10, step: duration / 12 })
  const moment = r ? r.first.minutes + player.at : 0
  const m = (v: number): string => `${v.toFixed(2).replace('-', '−')} m`
  const out = ready && ready.wantedHeight !== null && r?.reached === null
  const time = (label: string, key: 'firstTime' | 'secondTime' | 'at', hint?: string) => (
    <ParsedField label={label} value={f[key]} onChange={set(key)} parse={parseClock} field="clock" format={(s) => clock(s / 60)} hint={hint} testId={`nav-tide-${key}`} />
  )

  return (
    <ToolLayout
      pictures
      testId="nav-tide"
      form={
        <>
          <FormGroup title={t('tide.first')} description={t('tide.firstHint')}>
            <FieldRow>
              {time(t('tide.time'), 'firstTime')}
              <NumField label={t('tide.height')} value={f.firstHeight} onChange={set('firstHeight')} limits={LIMITS.tide} unit="m" testId="nav-tide-firstHeight" />
            </FieldRow>
          </FormGroup>
          <FormGroup title={t('tide.second')}>
            <FieldRow>
              {time(t('tide.time'), 'secondTime')}
              <NumField label={t('tide.height')} value={f.secondHeight} onChange={set('secondHeight')} limits={LIMITS.tide} unit="m" testId="nav-tide-secondHeight" />
            </FieldRow>
          </FormGroup>
          <FormGroup title={t('tide.wanted')} description={t('tide.wantedHint')}>
            <FieldRow>
              {time(t('tide.atTime'), 'at')}
              <NumField label={t('tide.atHeight')} value={f.height} onChange={set('height')} limits={LIMITS.tide} unit="m" testId="nav-tide-height" />
            </FieldRow>
          </FormGroup>
        </>
      }
      result={
        <ResultPanel
          testId="nav-tide-result"
          state={resultState(calc)}
          picture={
            ready && r ? (
              <Picture
              plain
            testId="nav-tide-picture"
            title={t('tide.pictureTitle')}
            caption={t('tide.pictureCaption')}
            controls={<PlayerBar player={player} end={duration} step={5} valueText={t('tide.moment', { time: clock(moment), height: m(cosineHeight(r.first, r.second, moment)) })} />}
          >
            <TideCurve result={r} at={moment} wanted={ready.wantedHeight} label={t('tide.pictureLabel', { from: clock(r.first.minutes), to: clock(r.second.minutes) })} unit="m" />
          </Picture>
            ) : undefined
          }
          value={r ? (r.at ? r.at.cosine.toFixed(2).replace('-', '−') : r.reached !== null ? clock(r.reached) : '—') : undefined}
          unit={r?.at ? 'm' : undefined}
          label={r?.at ? t('tide.heightAt', { time: clock(r.at.minutes) }) : ready && ready.wantedHeight !== null ? t('tide.timeOf', { height: m(ready.wantedHeight) }) : t('tide.result')}
          meta={r ? t(r.rising ? 'tide.rising' : 'tide.falling') : undefined}
          facts={
            r
              ? [
                  ...(r.at
                    ? [
                        { id: 'cosine', label: t('tide.cosine'), value: m(r.at.cosine), numeric: true },
                        { id: 'twelfths', label: t('tide.twelfths'), value: m(r.at.twelfths), numeric: true },
                      ]
                    : []),
                  ...(r.reached !== null && ready.wantedHeight !== null ? [{ id: 'reached', label: t('tide.timeOf', { height: m(ready.wantedHeight) }), value: clock(r.reached), numeric: true }] : []),
                  { id: 'range', label: t('tide.range'), value: m(r.range), numeric: true },
                  { id: 'duration', label: t('tide.duration'), value: `${Math.floor(r.duration / 60)}h ${String(Math.round(r.duration % 60)).padStart(2, '0')}m`, numeric: true },
                ]
              : undefined
          }
          warnings={r ? [...(out ? [t('tide.never')] : []), ...r.warnings] : undefined}
          steps={ready?.working}
          data={r ? { cosine: r.at?.cosine.toFixed(4), twelfths: r.at?.twelfths.toFixed(4), reached: r.reached?.toFixed(2) } : undefined}
        >
          <p className="text-label text-text-muted">{t('tide.note')}</p>
        </ResultPanel>
      }
    />
  )
}
