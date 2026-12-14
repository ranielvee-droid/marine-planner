import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { RadioCardGroup, Segmented } from '@/design/components'
import type { NavLogKind } from '@/domain/types'
import { todayYmd } from '@/domain/ymd'
import type { AmplitudeConvention, BodyId } from '@/lib/astro'

import type { Astro } from '../astro'
import { computeAmplitudeGyro, computeTimeAzimuthGyro, gyroResults, type AmplitudeForm, type CompassForm, type GyroForm } from '../calc'
import { BodyPicker } from '../components/BodyPicker'
import { useBodyName } from '../bodies'
import { ParsedField } from '../components/fields'
import { FieldRow, FormGroup, PositionFields, TimeFields } from '../components/inputs'
import { FigureIn } from '../components/figures'
import { ResultPanel } from '../components/result'
import { type ResultState } from '../working'
import { ToolLayout } from '../components/ToolLayout'
import { useDebounced, useNavSettings, useSaveToLog } from '../hooks'
import { demoPosition, initialPosition, initialTime, lonOrNull, resolvePosition, type PositionState, type TimeState } from '../inputs'
import { DEMO, isDemo } from '../model'
import { formatZoneDescription, parseBearing, parseNumber, parseVariation } from '../parse'

export type GyroMode = 'sunAzimuth' | 'amplitude' | 'bodyAzimuth'

const TEST_IDS: Record<GyroMode, string> = { sunAzimuth: 'nav-sun-azimuth', amplitude: 'nav-amplitude', bodyAzimuth: 'nav-body-azimuth' }

/**
 * Gyro error (and, optionally, compass error and deviation) from a body's computed true bearing:
 * - `sunAzimuth`: time azimuth of the Sun;
 * - `bodyAzimuth`: time azimuth of a star or planet;
 * - `amplitude`: the Sun rising or setting, with the horizon convention chosen each time (owner decision 1).
 */
export function GyroTool({ astro, mode }: { astro: Astro; mode: GyroMode }) {
  const { t } = useTranslation('navigation')
  const { nav, remember, zoneOffsetMinutes } = useNavSettings()
  const location = useLocation()
  const save = useSaveToLog()
  const bodyName = useBodyName(astro)
  const [demo] = useState(() => isDemo(location.search))
  const demoInputs = mode === 'sunAzimuth' ? DEMO.sunAzimuth : mode === 'amplitude' ? DEMO.amplitude : DEMO.bodyAzimuth

  const [body, setBody] = useState<BodyId | null>(() => (mode === 'bodyAzimuth' ? (demo ? DEMO.bodyAzimuth.body : null) : 'sun'))
  const [time, setTime] = useState<TimeState>(() => {
    const base = initialTime(nav, zoneOffsetMinutes, todayYmd(new Date(), 'utc'), formatZoneDescription)
    return demo ? { ...base, mode: 'utc', date: demoInputs.date, clock: demoInputs.clock } : base
  })
  const [pos, setPos] = useState<PositionState>(() => (demo ? demoPosition(demoInputs.lat, demoInputs.lon, astro.formatDM) : initialPosition(nav, (d) => astro.formatDM(d))))
  const [gyro, setGyro] = useState(() => (demo ? demoInputs.gyro : ''))
  const [compass, setCompass] = useState<CompassForm>(() =>
    demo && mode === 'sunAzimuth' ? { compass: DEMO.sunAzimuth.compass, variation: DEMO.sunAzimuth.variation } : { compass: '', variation: '' },
  )
  const [event, setEvent] = useState<'rising' | 'setting'>(() => (demo && mode === 'amplitude' ? DEMO.amplitude.event : 'rising'))
  const [convention, setConvention] = useState<AmplitudeConvention>(() => nav.amplitudeConvention)
  const [hoe, setHoe] = useState(() => (demo && mode === 'amplitude' ? DEMO.amplitude.heightOfEyeM : nav.heightOfEyeM === null ? '' : String(nav.heightOfEyeM)))

  const form = useDebounced<AmplitudeForm>(
    useMemo(() => ({ body, time, pos, gyro, compass, event, convention, hoe }), [body, time, pos, gyro, compass, event, convention, hoe]),
  )
  const calc = useMemo(
    () => (mode === 'amplitude' ? computeAmplitudeGyro(astro, form, nav.dut1Seconds) : computeTimeAzimuthGyro(astro, form as GyroForm, nav.dut1Seconds)),
    [astro, form, mode, nav.dut1Seconds],
  )
  const ready = calc.status === 'ready' ? calc : null
  const check = ready?.check
  const state: ResultState = calc.status === 'ready' ? { status: 'ready' } : calc.status === 'error' ? { status: 'error', message: calc.message } : { status: 'incomplete', missing: calc.missing }
  const qualifier = check ? (check.gyro.name === 'NIL' ? t('gyro.nil') : check.gyro.name === 'LOW' ? t('gyro.low') : t('gyro.high')) : undefined
  const testId = TEST_IDS[mode]

  const rememberDr = (): void => {
    const p = resolvePosition(pos)
    if (p.ok) remember({ lastDr: p.value })
  }

  /** The core writes a nil compass error or deviation as "NIL"; on screen it is a sentence-case word. */
  const named = (text: string): string => (text === 'NIL' ? t('gyro.nil') : text)

  const facts = check
    ? [
        { label: t('gyro.trueBearing'), value: astro.formatBearing(check.trueBearing), numeric: true, id: 'true' },
        { label: t('gyro.gyroBearing'), value: astro.formatBearing(ready.gyroBearing), numeric: true, id: 'gyro' },
        ...(check.azimuth ? [{ label: t('gyro.altitude'), value: astro.formatDM(check.azimuth.hc), numeric: true, id: 'alt' }] : []),
        ...(check.amplitude
          ? [
              { label: t('amplitude.amplitude'), value: check.amplitude.name, numeric: true, id: 'amp' },
              { label: t('amplitude.celestialBearing'), value: astro.formatBearing(check.amplitude.celestialBearing), numeric: true, id: 'celestial' },
              ...(check.amplitude.convention !== 'celestial'
                ? [{ label: t('amplitude.correction'), value: astro.formatSignedDeg(check.amplitude.correctionDeg, 2), numeric: true, id: 'correction' }]
                : []),
              { label: t('amplitude.timeAzimuth'), value: astro.formatBearing(check.amplitude.timeAzimuth), numeric: true, id: 'timeAz' },
            ]
          : []),
        ...(check.compass
          ? [
              { label: t('compass.magnetic'), value: astro.formatBearing(check.compass.magneticBearing), numeric: true, id: 'mag' },
              { label: t('compass.error'), value: named(check.compass.compassErrorText), numeric: check.compass.compassErrorText !== 'NIL', id: 'ce' },
              { label: t('compass.deviation'), value: named(check.compass.deviationText), numeric: check.compass.deviationText !== 'NIL', id: 'dev' },
            ]
          : []),
      ]
    : undefined

  const kind: NavLogKind = mode

  return (
    <ToolLayout
      testId={testId}
      form={
        <>
          {mode === 'bodyAzimuth' ? (
            <FormGroup title={t('gyro.bodyTitle')}>
              <BodyPicker astro={astro} label={t('fields.body')} value={body} onChange={setBody} groups={['planets', 'stars']} />
            </FormGroup>
          ) : null}
          {mode === 'amplitude' ? (
            <FormGroup title={t('amplitude.observedTitle')}>
              <Segmented
                label={t('amplitude.event')}
                fullWidth
                options={[
                  { value: 'rising', label: t('amplitude.rising') },
                  { value: 'setting', label: t('amplitude.setting') },
                ]}
                value={event}
                onChange={setEvent}
              />
              <div className="flex flex-col gap-1" data-testid="nav-convention">
                <span className="text-label font-strong text-text-muted">{t('amplitude.conventionLabel')}</span>
                {/* Two long choices: radio cards (each a framed option in every theme), not a reflowed segmented control. */}
                <RadioCardGroup
                  label={t('amplitude.conventionLabel')}
                  options={[
                    { value: 'lowerLimbHalfDiameter', title: t('amplitude.conventions.lowerLimbHalfDiameter') },
                    { value: 'celestial', title: t('amplitude.conventions.celestial') },
                  ]}
                  value={convention === 'celestial' ? 'celestial' : 'lowerLimbHalfDiameter'}
                  onChange={(v) => {
                    setConvention(v)
                    remember({ amplitudeConvention: v })
                  }}
                />
              </div>
            </FormGroup>
          ) : null}
          <TimeFields
            state={time}
            onChange={(patch) => setTime((prev) => ({ ...prev, ...patch }))}
            lon={lonOrNull(pos)}
            utcText={ready ? astro.formatUtc(ready.time.utc) : null}
            onModeChange={(timeMode) => remember({ timeMode })}
            title={t('gyro.timeTitle')}
          />
          <PositionFields astro={astro} state={pos} onChange={(patch) => setPos((prev) => ({ ...prev, ...patch }))} onCommit={rememberDr} />
          <FormGroup title={t('gyro.bearingTitle')}>
            <FieldRow>
              <ParsedField label={t('gyro.gyroBearing')} value={gyro} onChange={setGyro} parse={parseBearing} field="bearing" unit="°" format={(v) => v.toFixed(1).padStart(5, '0')} testId="nav-gyro" />
              {mode === 'amplitude' && convention !== 'celestial' ? (
                <ParsedField
                  label={t('observation.hoe')}
                  value={hoe}
                  onChange={setHoe}
                  parse={(text) => parseNumber(text, { min: 0, max: 100, unit: /\s*m$/i })}
                  field="hoe"
                  unit="m"
                  hint={t('amplitude.hoeHint')}
                  onCommit={(heightOfEyeM) => remember({ heightOfEyeM })}
                  testId="nav-hoe"
                />
              ) : null}
            </FieldRow>
          </FormGroup>
          <FormGroup title={t('compass.title')} description={t('compass.description')}>
            <FieldRow>
              <ParsedField
                label={t('compass.bearing')}
                value={compass.compass}
                onChange={(v) => setCompass((prev) => ({ ...prev, compass: v }))}
                parse={parseBearing}
                field="bearing"
                unit="°"
                format={(v) => v.toFixed(1).padStart(5, '0')}
                testId="nav-compass"
              />
              <ParsedField
                label={t('compass.variation')}
                value={compass.variation}
                onChange={(v) => setCompass((prev) => ({ ...prev, variation: v }))}
                parse={parseVariation}
                field="variation"
                hint={t('compass.variationHint')}
                format={(v) => (v === 0 ? '0.0' : `${Math.abs(v).toFixed(1)} ${v > 0 ? 'E' : 'W'}`)}
                inputMode="text"
                testId="nav-variation"
              />
            </FieldRow>
          </FormGroup>
        </>
      }
      result={
        <ResultPanel
          testId={`${testId}-result`}
          state={state}
          value={check ? `${Math.abs(check.gyro.errorDeg).toFixed(1)}°` : undefined}
          qualifier={qualifier}
          label={t('gyro.error')}
          maxChars={5}
          meta={check && ready && body ? <FigureIn text={t('gyro.meta', { body: bodyName(body), time: astro.formatUtc(ready.time.utc) })} figure={astro.formatUtc(ready.time.utc)} /> : undefined}
          facts={facts}
          warnings={check?.warnings}
          steps={ready?.working}
          resultKey={ready ? JSON.stringify([form, ready.check.trueBearing]) : undefined}
          data={
            check
              ? {
                  'true-bearing': check.trueBearing.toFixed(4),
                  'gyro-error': check.gyro.errorDeg.toFixed(4),
                  correction: check.amplitude ? check.amplitude.correctionDeg.toFixed(4) : undefined,
                  'celestial-bearing': check.amplitude ? check.amplitude.celestialBearing.toFixed(4) : undefined,
                  convention: check.amplitude?.convention,
                }
              : undefined
          }
          onSave={async () => {
            if (!ready || !body) return false
            return save({
              kind,
              observedAt: ready.time.utc.toISOString(),
              lat: ready.position.lat,
              lon: ready.position.lon,
              body,
              inputs: {
                body,
                utc: ready.time.utc.toISOString(),
                position: ready.position,
                gyroBearing: ready.gyroBearing,
                compass: ready.compass,
                timeMode: time.mode,
                ...(mode === 'amplitude' ? { event, convention, heightOfEyeM: convention === 'celestial' ? null : (() => { const h = parseNumber(hoe, { min: 0, max: 100, unit: /\s*m$/i }); return h.ok ? h.value : null })() } : {}),
                dut1Seconds: nav.dut1Seconds,
              },
              results: gyroResults(ready),
              steps: ready.working,
              warnings: ready.check.warnings,
            })
          }}
        />
      }
    />
  )
}
