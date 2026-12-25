import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { todayYmd } from '@/domain/ymd'
import { PlayerBar } from '@/features/colregs/scene/PlayerBar'
import { usePlayer } from '@/features/colregs/scene/usePlayer'

import type { Astro } from '../astro'
import { AngleField, ParsedField } from '../components/fields'
import { FormGroup, ObservationFields, PositionFields, TimeFields } from '../components/inputs'
import { ResultPanel } from '../components/result'
import { ToolLayout } from '../components/ToolLayout'
import { WithAstro } from '../components/WithAstro'
import { useDebounced, useNavSettings, useSaveToLog } from '../hooks'
import { demoPosition, initialObservation, initialPosition, initialTime, lonOrNull, resolvePosition, tidyAngle, type ObservationState, type PositionState, type TimeState } from '../inputs'
import { DEMO, isDemo } from '../model'
import { formatZoneDescription, parseBearing } from '../parse'
import { Picture } from '../pictures/Picture'
import { PolarisCircle } from '../pictures/PolarisCircle'
import { computePolaris, type PolarisForm } from '../toolCalc'
import { resultState } from '../working'

function PolarisTool({ astro }: { astro: Astro }) {
  const { t } = useTranslation('navigation')
  const { nav, remember, zoneOffsetMinutes } = useNavSettings()
  const save = useSaveToLog()
  const location = useLocation()
  const [demo] = useState(() => isDemo(location.search))
  const D = DEMO.polaris
  const [time, setTime] = useState<TimeState>(() => {
    const base = initialTime(nav, zoneOffsetMinutes, todayYmd(new Date(), 'utc'), formatZoneDescription)
    return demo ? { ...base, mode: 'utc', date: D.date, clock: D.clock } : base
  })
  const [pos, setPos] = useState<PositionState>(() => (demo ? demoPosition(D.lat, D.lon, astro.formatDM) : initialPosition(nav, (d) => astro.formatDM(d))))
  const [obs, setObs] = useState<ObservationState>(() => ({ ...initialObservation(nav), ...(demo ? { hoe: D.heightOfEyeM, ie: D.indexErrorMin } : {}) }))
  const [hs, setHs] = useState(() => (demo ? tidyAngle(D.hs, 'alt', astro.formatDM) : ''))
  const [gyro, setGyro] = useState<string>(demo ? D.gyro : '')
  const form = useDebounced<PolarisForm>(useMemo(() => ({ time, pos, obs, hs, gyro }), [time, pos, obs, hs, gyro]))
  const calc = useMemo(() => computePolaris(astro, form, nav.dut1Seconds), [astro, form, nav.dut1Seconds])
  const ready = calc.status === 'ready' ? calc : null
  const player = usePlayer({ end: 24, rate: 2, step: 1 })

  const check = ready?.gyro
  const named = check ? (check.name === 'NIL' ? t('gyro.nil') : `${Math.abs(check.errorDeg).toFixed(1)}° ${t(check.name === 'LOW' ? 'gyro.low' : 'gyro.high')}`) : null
  const lha = ready ? astro.norm360(ready.result.lha + player.at * 15.041) : 0
  // Height of the star over the pole, near enough: p · cos LHA.
  const over = ready ? (90 - ready.result.position.dec) * 60 * astro.cosd(lha) : 0
  const difference = t(over >= 0 ? 'polaris.above' : 'polaris.below', { minutes: Math.abs(over).toFixed(0) })

  return (
    <ToolLayout
      pictures
      testId="nav-polaris"
      form={
        <>
          <TimeFields state={time} onChange={(p) => setTime((prev) => ({ ...prev, ...p }))} lon={lonOrNull(pos)} utcText={ready ? astro.formatUtc(ready.time.utc) : null} onModeChange={(timeMode) => remember({ timeMode })} title={t('sight.timeTitle')} />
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
          <ObservationFields state={obs} onChange={(p) => setObs((prev) => ({ ...prev, ...p }))} onRemember={remember} title={t('sight.sextantTitle')}>
            <AngleField label={t('fields.hs')} kind="alt" value={hs} onChange={setHs} formatDM={(d) => astro.formatDM(d)} placeholder={t('fields.hsPlaceholder')} testId="nav-hs" />
          </ObservationFields>
          <FormGroup title={t('polaris.gyroTitle')} description={t('polaris.gyroHint')}>
            <ParsedField label={t('gyro.gyroBearing')} value={gyro} onChange={setGyro} parse={parseBearing} field="bearing" unit="°" format={(v) => v.toFixed(1).padStart(5, '0')} testId="nav-gyro" />
          </FormGroup>
        </>
      }
      result={
        <ResultPanel
          testId="nav-polaris-result"
          state={resultState(calc)}
          picture={
            ready ? (
              <Picture
              plain
            testId="nav-polaris-picture"
            title={t('polaris.pictureTitle')}
            caption={t('polaris.pictureCaption')}
            controls={<PlayerBar player={player} end={24} step={0.5} valueText={t('polaris.moment', { hours: player.at.toFixed(1), difference })} />}
          >
            <PolarisCircle lha={lha} words={{ label: t('polaris.pictureLabel', { difference }), pole: t('polaris.pole'), star: 'Polaris', west: t('polaris.west'), east: t('polaris.east'), horizon: t('polaris.horizon'), difference }} />
          </Picture>
            ) : undefined
          }
          value={ready ? astro.formatLat(ready.result.lat) : undefined}
          label={t('polaris.latitude')}
          meta={ready ? t('noon.meta', { time: astro.formatUtc(ready.time.utc) }) : undefined}
          facts={
            ready
              ? [
                  { id: 'ho', label: t('sight.ho'), value: astro.formatDM(ready.ho), numeric: true },
                  { id: 'correction', label: t('polaris.correction'), value: astro.formatArcmin((ready.result.lat - ready.ho) * 60), numeric: true },
                  { id: 'difference', label: t('noon.difference'), value: `${Math.abs(ready.latDifferenceMin).toFixed(1)}′ ${ready.latDifferenceMin < 0 ? 'S' : 'N'}`, numeric: true },
                  { id: 'true', label: t('gyro.trueBearing'), value: astro.formatBearing(ready.bearing), numeric: true },
                  ...(named ? [{ id: 'gyro', label: t('gyro.error'), value: named, numeric: check!.name !== 'NIL' }] : []),
                ]
              : undefined
          }
          warnings={ready?.warnings}
          steps={ready?.working}
          resultKey={ready ? JSON.stringify(form) : undefined}
          data={ready ? { lat: ready.result.lat.toFixed(5), 'true-bearing': ready.bearing.toFixed(3) } : undefined}
          onSave={async () => {
            if (!ready) return false
            return save({
              kind: 'polaris',
              observedAt: ready.time.utc.toISOString(),
              lat: ready.position.lat,
              lon: ready.position.lon,
              body: 'star:Polaris',
              inputs: { utc: ready.time.utc.toISOString(), position: ready.position, hs: ready.hs, observation: { ...ready.obs }, gyroBearing: ready.gyroBearing, dut1Seconds: nav.dut1Seconds },
              results: { lat: ready.result.lat, ho: ready.ho, latDifferenceMin: ready.latDifferenceMin, trueBearing: ready.bearing, ...(check ? { gyroErrorDeg: check.errorDeg, gyroErrorName: check.name } : {}) },
              steps: ready.working,
              warnings: ready.warnings,
            })
          }}
        />
      }
    />
  )
}

export default function PolarisScreen() {
  return <WithAstro tool={PolarisTool} testId="nav-polaris" />
}
