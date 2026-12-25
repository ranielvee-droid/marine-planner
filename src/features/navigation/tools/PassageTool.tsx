import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { Segmented } from '@/design/components'
import { PlayerBar } from '@/features/colregs/scene/PlayerBar'
import { usePlayer } from '@/features/colregs/scene/usePlayer'

import type { Astro } from '../astro'
import { DataTable } from '../components/DataTable'
import { FieldRow, FormGroup, PositionFields } from '../components/inputs'
import { NumField } from '../components/NumField'
import { ResultPanel } from '../components/result'
import { ToolLayout } from '../components/ToolLayout'
import { WithAstro } from '../components/WithAstro'
import { useDebounced, useNavSettings } from '../hooks'
import { demoPosition, initialPosition, type PositionState } from '../inputs'
import { DEMO, isDemo } from '../model'
import { Picture } from '../pictures/Picture'
import { TrackMap } from '../pictures/TrackMap'
import { computePassage, LIMITS, type PassageForm } from '../toolCalc'
import { resultState } from '../working'

function PassageTool({ astro }: { astro: Astro }) {
  const { t, i18n } = useTranslation('navigation')
  const { nav } = useNavSettings()
  const location = useLocation()
  const [demo] = useState(() => isDemo(location.search))
  const D = DEMO.passage
  const [from, setFrom] = useState<PositionState>(() => (demo ? demoPosition(D.from.lat, D.from.lon, astro.formatDM) : initialPosition(nav, (d) => astro.formatDM(d))))
  const [to, setTo] = useState<PositionState>(() => (demo ? demoPosition(D.to.lat, D.to.lon, astro.formatDM) : { lat: '', latHem: 'N', lon: '', lonHem: 'E' }))
  const [leg, setLeg] = useState<string>(demo ? D.leg : '300')
  const [speed, setSpeed] = useState<string>(demo ? D.speed : '')
  const form = useDebounced<PassageForm>(useMemo(() => ({ from, to, leg, speed }), [from, to, leg, speed]))
  const calc = useMemo(() => computePassage(form), [form])
  const ready = calc.status === 'ready' ? calc : null
  const r = ready?.result
  const end = Math.max(1, r?.gc.distance ?? 1)
  const player = usePlayer({ end, rate: end / 9, step: end / 12 })
  const [view, setView] = useState<'globe' | 'chart'>('globe')
  const miles = (v: number): string => `${v.toLocaleString(i18n.language || 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} nm`
  const steaming = (v: number): string => {
    const hours = Math.round(v / ready!.speed!)
    return `${Math.floor(hours / 24)}d ${String(hours % 24).padStart(2, '0')}h`
  }

  return (
    <ToolLayout
      pictures
      testId="nav-passage"
      form={
        <>
          <PositionFields astro={astro} state={from} onChange={(p) => setFrom((prev) => ({ ...prev, ...p }))} title={t('passage.from')} testId="nav-from" />
          <PositionFields astro={astro} state={to} onChange={(p) => setTo((prev) => ({ ...prev, ...p }))} title={t('passage.to')} testId="nav-to" />
          <FormGroup title={t('passage.legsTitle')}>
            <FieldRow>
              <NumField label={t('passage.leg')} value={leg} onChange={setLeg} limits={LIMITS.leg} unit="nm" testId="nav-leg" />
              <NumField label={t('passage.speed')} value={speed} onChange={setSpeed} limits={LIMITS.speed} unit="kn" testId="nav-speed" />
            </FieldRow>
          </FormGroup>
        </>
      }
      result={
        <ResultPanel
          testId="nav-passage-result"
          state={resultState(calc)}
          picture={
            ready && r ? (
              <Picture
              plain
              testId="nav-passage-picture"
              title={t('passage.pictureTitle')}
              caption={t(view === 'globe' ? 'passage.globeCaption' : 'passage.chartCaption')}
              controls={
                <>
                  <Segmented
                    label={t('passage.view')}
                    fullWidth
                    options={[
                      { value: 'globe', label: t('passage.globe') },
                      { value: 'chart', label: t('passage.chart') },
                    ]}
                    value={view}
                    onChange={setView}
                  />
                  <PlayerBar player={player} end={end} step={Math.max(1, Math.round(end / 100))} valueText={miles(player.at)} label={t('passage.run')} />
                </>
              }
            >
              <TrackMap result={r} from={ready.from} to={ready.to} at={player.at} view={view} label={t('passage.pictureLabel', { distance: miles(r.gc.distance) })} words={{ from: t('passage.fromShort'), to: t('passage.toShort'), vertex: t('passage.vertexShort') }} />
            </Picture>
            ) : undefined
          }
          value={r ? r.gc.distance.toLocaleString(i18n.language || 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : undefined}
          unit="nm"
          label={t('passage.gcDistance')}
          meta={r ? t('passage.meta', { saving: miles(Math.max(0, r.saving)) }) : undefined}
          facts={
            r
              ? [
                  { id: 'initial', label: t('passage.initial'), value: astro.formatBearing(r.gc.initial), numeric: true },
                  { id: 'final', label: t('passage.final'), value: astro.formatBearing(r.gc.final), numeric: true },
                  { id: 'vertex', label: t(r.vertex.onTrack ? 'passage.vertex' : 'passage.vertexOff'), value: `${astro.formatLat(r.vertex.lat)}  ${astro.formatLon(r.vertex.lon)}`, numeric: true },
                  { id: 'rhumb', label: t('passage.rhumb'), value: `${miles(r.rhumb.distance)}, ${astro.formatBearing(r.rhumb.course)}`, numeric: true },
                  { id: 'sailed', label: t('passage.sailed'), value: miles(r.sailed), numeric: true },
                  ...(ready.speed ? [{ id: 'time', label: t('passage.time', { speed: ready.speed }), value: steaming(r.sailed), numeric: true }] : []),
                ]
              : undefined
          }
          warnings={r?.warnings}
          steps={ready?.working}
          data={r ? { distance: r.gc.distance.toFixed(3), initial: r.gc.initial.toFixed(3), rhumb: r.rhumb.distance.toFixed(3) } : undefined}
        >
          <p className="text-label text-text-muted">{t('passage.note')}</p>
        </ResultPanel>
      }
      aside={
        ready && r ? (
          <Picture testId="nav-waypoints" title={t('passage.waypoints')} caption={t('passage.waypointsCaption')}>
              <DataTable
                caption={t('passage.waypointCount', { count: r.waypoints.length })}
                head={[t('passage.position'), t('passage.course'), t('passage.distance')]}
                rows={r.waypoints.map((w, i) => ({
                  key: String(i),
                  cells: [
                    <span className="flex flex-col">
                      <span className="numerals">{astro.formatLat(w.lat)}</span>
                      <span className="numerals">{astro.formatLon(w.lon)}</span>
                    </span>,
                    w.course === null ? '' : astro.formatBearing(w.course),
                    w.leg === null ? '' : miles(w.leg),
                  ],
                }))}
              />
            </Picture>
        ) : undefined
      }
    />
  )
}

export default function PassageScreen() {
  return <WithAstro tool={PassageTool} testId="nav-passage" />
}
