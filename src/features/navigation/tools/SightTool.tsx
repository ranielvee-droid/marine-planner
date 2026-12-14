import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { Segmented } from '@/design/components'
import { todayYmd } from '@/domain/ymd'
import type { BodyId, Limb } from '@/lib/astro'

import { useAstro, type Astro } from '../astro'
import { computeSight, sightResults, type SightForm } from '../calc'
import { BodyPicker } from '../components/BodyPicker'
import { useBodyName } from '../bodies'
import { AngleField } from '../components/fields'
import { FormGroup, ObservationFields, PositionFields, TimeFields } from '../components/inputs'
import { LopPlot } from '../components/plots'
import { FigureIn } from '../components/figures'
import { ResultPanel } from '../components/result'
import { type ResultState } from '../working'
import { ToolLayout, ToolSkeleton } from '../components/ToolLayout'
import { useDebounced, useNavSettings, useSaveToLog } from '../hooks'
import { demoPosition, initialObservation, initialPosition, initialTime, lonOrNull, resolvePosition, tidyAngle, type ObservationState, type PositionState, type TimeState } from '../inputs'
import { DEMO, isDemo } from '../model'
import { formatZoneDescription } from '../parse'

/** Sight reduction by the intercept method: one body, one time, the DR and the sextant altitude. */
export default function SightToolScreen() {
  const astro = useAstro()
  if (!astro) return <ToolSkeleton testId="nav-sight" />
  return <SightTool astro={astro} />
}

export function SightTool({ astro }: { astro: Astro }) {
  const { t } = useTranslation('navigation')
  const { nav, remember, zoneOffsetMinutes } = useNavSettings()
  const location = useLocation()
  const save = useSaveToLog()
  const bodyName = useBodyName(astro)
  const [demo] = useState(() => isDemo(location.search))
  const [body, setBody] = useState<BodyId | null>(() => (demo ? DEMO.sight.body : 'sun'))
  const [limb, setLimb] = useState<Limb>('lower')
  const [time, setTime] = useState<TimeState>(() => {
    const base = initialTime(nav, zoneOffsetMinutes, todayYmd(new Date(), 'utc'), formatZoneDescription)
    return demo ? { ...base, mode: 'utc', date: DEMO.sight.date, clock: DEMO.sight.clock } : base
  })
  const [pos, setPos] = useState<PositionState>(() =>
    demo ? demoPosition(DEMO.sight.lat, DEMO.sight.lon, astro.formatDM) : initialPosition(nav, (d) => astro.formatDM(d)),
  )
  const [obs, setObs] = useState<ObservationState>(() => (demo ? { ...initialObservation(nav), hoe: DEMO.sight.heightOfEyeM, ie: DEMO.sight.indexErrorMin } : initialObservation(nav)))
  const [hs, setHs] = useState<string>(() => (demo ? tidyAngle(DEMO.sight.hs, 'alt', astro.formatDM) : ''))

  const form = useDebounced<SightForm>(useMemo(() => ({ body, limb, time, pos, obs, hs }), [body, limb, time, pos, obs, hs]))
  const calc = useMemo(() => computeSight(astro, form, nav.dut1Seconds), [astro, form, nav.dut1Seconds])
  const ready = calc.status === 'ready' ? calc : null
  const r = ready?.reduction
  const kind = body ? astro.bodyKind(body) : null
  const state: ResultState = calc.status === 'ready' ? { status: 'ready' } : calc.status === 'error' ? { status: 'error', message: calc.message } : { status: 'incomplete', missing: calc.missing }
  const direction = r ? (r.direction === 'toward' ? t('sight.toward') : t('sight.away')) : ''

  const rememberDr = (): void => {
    const p = resolvePosition(pos)
    if (p.ok) remember({ lastDr: p.value })
  }

  return (
    <ToolLayout
      testId="nav-sight"
      form={
        <>
          <FormGroup title={t('sight.bodyTitle')}>
            <BodyPicker astro={astro} label={t('fields.body')} value={body} onChange={setBody} />
            {kind === 'sun' || kind === 'moon' ? (
              <Segmented
                label={t('fields.limb')}
                fullWidth
                options={[
                  { value: 'lower', label: t('fields.lowerLimb') },
                  { value: 'upper', label: t('fields.upperLimb') },
                ]}
                value={limb === 'upper' ? 'upper' : 'lower'}
                onChange={(v) => setLimb(v)}
              />
            ) : null}
          </FormGroup>
          <TimeFields
            state={time}
            onChange={(patch) => setTime((prev) => ({ ...prev, ...patch }))}
            lon={lonOrNull(pos)}
            utcText={ready ? astro.formatUtc(ready.time.utc) : null}
            onModeChange={(timeMode) => remember({ timeMode })}
            title={t('sight.timeTitle')}
          />
          <PositionFields astro={astro} state={pos} onChange={(patch) => setPos((prev) => ({ ...prev, ...patch }))} title={t('position.drTitle')} onCommit={rememberDr} />
          <ObservationFields state={obs} onChange={(patch) => setObs((prev) => ({ ...prev, ...patch }))} onRemember={remember} title={t('sight.sextantTitle')}>
            <AngleField label={t('fields.hs')} kind="alt" value={hs} onChange={setHs} formatDM={(d) => astro.formatDM(d)} placeholder={t('fields.hsPlaceholder')} testId="nav-hs" />
          </ObservationFields>
        </>
      }
      result={
        <ResultPanel
          testId="nav-sight-result"
          state={state}
          value={r ? Math.abs(r.interceptNm).toFixed(1) : undefined}
          unit="nm"
          qualifier={direction}
          label={t('sight.intercept')}
          maxChars={5}
          meta={r ? <FigureIn text={t('sight.meta', { body: bodyName(r.body), time: astro.formatUtc(r.utc) })} figure={astro.formatUtc(r.utc)} /> : undefined}
          facts={
            r
              ? [
                  { label: t('sight.ho'), value: astro.formatDM(r.ho), numeric: true, id: 'ho' },
                  { label: t('sight.hc'), value: astro.formatDM(r.hc), numeric: true, id: 'hc' },
                  { label: t('sight.zn'), value: astro.formatBearing(r.zn), numeric: true, id: 'zn' },
                  { label: t('sight.interceptPoint'), value: `${astro.formatLat(r.lop.point.lat)}  ${astro.formatLon(r.lop.point.lon)}`, numeric: true, id: 'ip' },
                ]
              : undefined
          }
          warnings={r?.warnings}
          steps={ready?.working}
          resultKey={ready ? JSON.stringify(ready.record) : undefined}
          data={r ? { intercept: r.interceptNm.toFixed(3), zn: r.zn.toFixed(3), hc: r.hc.toFixed(5), direction: r.direction } : undefined}
          onSave={async () => {
            if (!ready || !r) return false
            return save({
              kind: 'sight',
              observedAt: r.utc.toISOString(),
              lat: r.dr.lat,
              lon: r.dr.lon,
              body: r.body,
              inputs: { ...ready.record, timeMode: time.mode },
              results: sightResults(r),
              steps: ready.working,
              warnings: r.warnings,
            })
          }}
        />
      }
      aside={
        r ? (
          <LopPlot zn={r.zn} interceptNm={r.interceptNm} znFigure={astro.formatBearing(r.zn)} interceptFigure={`${Math.abs(r.interceptNm).toFixed(1)} nm`} direction={direction} />
        ) : null
      }
    />
  )
}
