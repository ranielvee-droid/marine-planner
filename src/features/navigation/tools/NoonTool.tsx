import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { Segmented } from '@/design/components'
import { todayYmd } from '@/domain/ymd'
import { PlayerBar } from '@/features/colregs/scene/PlayerBar'
import { usePlayer } from '@/features/colregs/scene/usePlayer'

import type { Astro } from '../astro'
import { AngleField, ParsedField } from '../components/fields'
import { FieldRow, FormGroup, ObservationFields, PositionFields, TimeFields } from '../components/inputs'
import { NumField } from '../components/NumField'
import { ResultPanel } from '../components/result'
import { ToolLayout } from '../components/ToolLayout'
import { WithAstro } from '../components/WithAstro'
import { useDebounced, useNavSettings, useSaveToLog } from '../hooks'
import { demoPosition, initialObservation, initialPosition, initialTime, lonOrNull, resolvePosition, tidyAngle, type ObservationState, type PositionState, type TimeState } from '../inputs'
import { DEMO, isDemo } from '../model'
import { formatZoneDescription, parseBearing } from '../parse'
import { MeridianSection, NoonCurve } from '../pictures/NoonPictures'
import { Picture } from '../pictures/Picture'
import { computeNoon, LIMITS, type NoonForm } from '../toolCalc'
import { resultState } from '../working'

function NoonTool({ astro }: { astro: Astro }) {
  const { t } = useTranslation('navigation')
  const { nav, remember, zoneOffsetMinutes } = useNavSettings()
  const save = useSaveToLog()
  const location = useLocation()
  const [demo] = useState(() => isDemo(location.search))
  const D = DEMO.noon
  const [time, setTime] = useState<TimeState>(() => {
    const base = initialTime(nav, zoneOffsetMinutes, todayYmd(new Date(), 'utc'), formatZoneDescription)
    return demo ? { ...base, mode: 'utc', date: D.date, clock: D.clock } : base
  })
  const [pos, setPos] = useState<PositionState>(() => (demo ? demoPosition(D.lat, D.lon, astro.formatDM) : initialPosition(nav, (d) => astro.formatDM(d))))
  const [course, setCourse] = useState<string>(demo ? D.course : '')
  const [speed, setSpeed] = useState<string>(demo ? D.speed : '')
  const [limb, setLimb] = useState<'lower' | 'upper'>('lower')
  const [bearing, setBearing] = useState<'auto' | 'N' | 'S'>('auto')
  const [obs, setObs] = useState<ObservationState>(() => ({ ...initialObservation(nav), ...(demo ? { hoe: D.heightOfEyeM, ie: D.indexErrorMin } : {}) }))
  const [hs, setHs] = useState(() => (demo ? tidyAngle(D.hs, 'alt', astro.formatDM) : ''))
  const form = useDebounced<NoonForm>(useMemo(() => ({ time, pos, course, speed, limb, bearing, obs, hs }), [time, pos, course, speed, limb, bearing, obs, hs]))
  const calc = useMemo(() => computeNoon(astro, form, nav.dut1Seconds), [astro, form, nav.dut1Seconds])
  const ready = calc.status === 'ready' ? calc : null
  const noon = ready?.noon
  const player = usePlayer({ end: 60, rate: 6, step: 5 })

  const curve = useMemo(() => {
    if (!ready) return []
    const { utc, drAtNoon } = ready.noon
    return Array.from({ length: 61 }, (_, i) => {
      const minutes = i - 30
      const at = astro.movePosition(drAtNoon, ready.course, (ready.speed * minutes) / 60)
      return { minutes, alt: astro.altitudeOf('sun', new Date(utc.getTime() + minutes * 60_000), at) }
    })
  }, [astro, ready])
  const moment = Math.round(player.at) - 30
  const drop = curve.length ? (Math.max(...curve.map((c) => c.alt)) - curve[Math.min(60, Math.round(player.at))]!.alt) * 60 : 0
  const difference = noon?.latDifferenceMin ?? null
  const solved = noon && noon.lat !== null
  const lat = noon?.lat ?? noon?.drAtNoon.lat ?? 0

  return (
    <ToolLayout
      pictures
      testId="nav-noon"
      form={
        <>
          <TimeFields state={time} onChange={(p) => setTime((prev) => ({ ...prev, ...p }))} lon={lonOrNull(pos)} utcText={ready ? astro.formatUtc(ready.time.utc) : null} onModeChange={(timeMode) => remember({ timeMode })} title={t('noon.timeTitle')} />
          <PositionFields
            astro={astro}
            state={pos}
            onChange={(p) => setPos((prev) => ({ ...prev, ...p }))}
            title={t('position.drTitle')}
            onCommit={() => {
              const p = resolvePosition(pos)
              if (p.ok) remember({ lastDr: p.value })
            }}
          />
          <FormGroup title={t('noon.runTitle')} description={t('noon.runHint')}>
            <FieldRow>
              <ParsedField label={t('noon.course')} value={course} onChange={setCourse} parse={parseBearing} field="course" unit="°" testId="nav-course" />
              <NumField label={t('noon.speed')} value={speed} onChange={setSpeed} limits={LIMITS.speed} unit="kn" testId="nav-speed" />
            </FieldRow>
          </FormGroup>
          <ObservationFields state={obs} onChange={(p) => setObs((prev) => ({ ...prev, ...p }))} onRemember={remember} title={t('noon.sextantTitle')}>
            <AngleField label={t('noon.hs')} kind="alt" value={hs} onChange={setHs} formatDM={(d) => astro.formatDM(d)} hint={t('noon.hsHint')} testId="nav-hs" />
            <Segmented
              label={t('fields.limb')}
              fullWidth
              options={[
                { value: 'lower', label: t('fields.lowerLimb') },
                { value: 'upper', label: t('fields.upperLimb') },
              ]}
              value={limb}
              onChange={setLimb}
            />
            <div className="flex flex-col gap-1">
              <span className="text-label font-strong text-text-muted">{t('noon.bearing')}</span>
              <Segmented label={t('noon.bearing')} fullWidth options={(['auto', 'N', 'S'] as const).map((value) => ({ value, label: t(`noon.bearings.${value}`) }))} value={bearing} onChange={setBearing} />
            </div>
          </ObservationFields>
        </>
      }
      result={
        <ResultPanel
          testId="nav-noon-result"
          state={resultState(calc)}
          picture={
            noon ? (
              <Picture
              plain testId="nav-meridian-picture" title={t('noon.sectionTitle')} caption={t('noon.sectionCaption')}>
              <MeridianSection
                lat={lat}
                dec={noon.sun.dec}
                words={{ label: t('noon.sectionLabel', { alt: astro.formatDM(90 - Math.abs(lat - noon.sun.dec)) }), zenith: t('noon.zenith'), sun: t('noon.sun'), equator: t('noon.equator'), n: t('fields.north'), s: t('fields.south'), lat: 'L', dec: 'd', z: 'z' }}
              />
            </Picture>
            ) : undefined
          }
          value={noon ? (solved ? astro.formatLat(noon.lat!) : astro.formatUtc(noon.utc).slice(-12, -4)) : undefined}
          unit={noon && !solved ? 'UTC' : undefined}
          label={t(solved ? 'noon.latitude' : 'noon.lan')}
          meta={noon ? t(solved ? 'noon.meta' : 'noon.metaForecast', { time: astro.formatUtc(noon.utc) }) : undefined}
          facts={
            noon
              ? [
                  { id: 'lan', label: t('noon.lan'), value: astro.formatUtc(noon.utc), numeric: true },
                  { id: 'dr', label: t('noon.drAtNoon'), value: `${astro.formatLat(noon.drAtNoon.lat)}  ${astro.formatLon(noon.drAtNoon.lon)}`, numeric: true },
                  { id: 'dec', label: t('noon.dec'), value: astro.formatDec(noon.sun.dec), numeric: true },
                  { id: 'side', label: t('noon.bearing'), value: t(`noon.bearings.${noon.bearing}`) },
                  { id: 'expected', label: t('noon.expected'), value: astro.formatDM(noon.expectedHs), numeric: true },
                  ...(difference === null ? [] : [{ id: 'difference', label: t('noon.difference'), value: `${Math.abs(difference).toFixed(1)}′ ${difference < 0 ? 'S' : 'N'}`, numeric: true }]),
                ]
              : undefined
          }
          warnings={noon?.warnings}
          steps={ready?.working}
          resultKey={ready ? JSON.stringify(form) : undefined}
          data={noon ? { lat: noon.lat?.toFixed(5), noon: noon.utc.toISOString(), 'expected-hs': noon.expectedHs.toFixed(4) } : undefined}
          onSave={
            solved && ready
              ? () =>
                  save({
                    kind: 'noon',
                    observedAt: noon.utc.toISOString(),
                    lat: noon.drAtNoon.lat,
                    lon: noon.drAtNoon.lon,
                    body: 'sun',
                    inputs: { utc: ready.time.utc.toISOString(), position: ready.position, course: ready.course, speed: ready.speed, hs: ready.hs, limb, bearing: noon.bearing, observation: { ...ready.obs }, dut1Seconds: nav.dut1Seconds },
                    results: { lat: noon.lat!, ho: noon.correction!.ho, latDifferenceMin: difference! },
                    steps: ready.working,
                    warnings: noon.warnings,
                  })
              : undefined
          }
        />
      }
      aside={
        noon ? (
          <Picture
              testId="nav-noon-curve"
              title={t('noon.curveTitle')}
              caption={t('noon.curveCaption')}
              controls={<PlayerBar player={player} end={60} step={1} valueText={t('noon.moment', { minutes: moment > 0 ? `+${moment}` : moment < 0 ? `−${-moment}` : '0', drop: drop.toFixed(1) })} />}
            >
              <NoonCurve curve={curve} at={player.at - 30} label={t('noon.curveTitle')} />
            </Picture>
        ) : undefined
      }
    />
  )
}

export default function NoonScreen() {
  return <WithAstro tool={NoonTool} testId="nav-noon" />
}
