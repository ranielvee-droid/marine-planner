import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { DateField, IconButton, Segmented, Toggle } from '@/design/components'
import { ChevronLeft, ChevronRight } from '@/design/icons'
import { addDaysYmd, todayYmd } from '@/domain/ymd'
import { PlayerBar } from '@/features/colregs/scene/PlayerBar'
import { usePlayer } from '@/features/colregs/scene/usePlayer'

import type { Astro } from '../astro'
import { ParsedField } from '../components/fields'
import { HeroPair } from '../components/HeroPair'
import { FormGroup, PositionFields } from '../components/inputs'
import { ResultPanel } from '../components/result'
import { ToolLayout } from '../components/ToolLayout'
import { WithAstro } from '../components/WithAstro'
import { useDebounced, useNavSettings } from '../hooks'
import { demoPosition, initialPosition, resolvePosition, zdFromOffset, type PositionState, type TimeMode } from '../inputs'
import { DEMO, isDemo } from '../model'
import { formatZoneDescription, parseZoneDescription } from '../parse'
import { DaySky, MoonDisc } from '../pictures/DaySky'
import { sampleAt } from '../pictures/geometry'
import { Picture } from '../pictures/Picture'
import { computeSunMoon, hhmm, type SunMoonForm } from '../toolCalc'
import { resultState } from '../working'

function SunMoonTool({ astro }: { astro: Astro }) {
  const { t } = useTranslation('navigation')
  const { nav, remember, zoneOffsetMinutes } = useNavSettings()
  const location = useLocation()
  const [demo] = useState(() => isDemo(location.search))
  const [mode, setMode] = useState<TimeMode>(demo ? 'zone' : nav.timeMode)
  const [date, setDate] = useState<string | null>(demo ? DEMO.sunMoon.date : todayYmd(new Date(), 'utc'))
  const [zd, setZd] = useState(demo ? DEMO.sunMoon.zd : formatZoneDescription(zdFromOffset(zoneOffsetMinutes)))
  const [pos, setPos] = useState<PositionState>(() => (demo ? demoPosition(DEMO.sunMoon.lat, DEMO.sunMoon.lon, astro.formatDM) : initialPosition(nav, (d) => astro.formatDM(d))))
  const [eye, setEye] = useState(false)
  const hoe = eye ? nav.heightOfEyeM : null
  const form = useDebounced<SunMoonForm>(useMemo(() => ({ mode, date, zd, pos, heightOfEyeM: hoe }), [mode, date, zd, pos, hoe]))
  const calc = useMemo(() => computeSunMoon(astro, form, nav.dut1Seconds), [astro, form, nav.dut1Seconds])
  const ready = calc.status === 'ready' ? calc : null
  const player = usePlayer({ end: 1440, rate: 120, step: 60 })

  const day = ready?.day
  const time = (utc: Date): string => hhmm(utc, ready!.offset)
  const all = (id: string): string => day!.sun.filter((e) => e.id === id).map((e) => time(e.utc)).join(', ') || t('sunMoon.none')
  const moonAll = (id: string): string => day!.moon.filter((e) => e.id === id).map((e) => time(e.utc)).join(', ') || t('sunMoon.none')
  const clockName = mode === 'zone' ? t('sunMoon.clock.zone', { zd: form.zd }) : t(`sunMoon.clock.${mode}`)
  const state = day?.sunState
  const facts = day
    ? [
        ...(['nauticalDawn', 'civilDawn', 'sunrise', 'noon', 'sunset', 'civilDusk', 'nauticalDusk'] as const).map((id) => ({ id, label: t(`sunMoon.events.${id}`), value: all(id), numeric: true })),
        { id: 'daylight', label: t('sunMoon.daylight'), value: `${Math.floor(Math.round(day.daylightMinutes) / 60)}h ${String(Math.round(day.daylightMinutes) % 60).padStart(2, '0')}m`, numeric: true },
        ...(['moonrise', 'moonTransit', 'moonset'] as const).map((id) => ({ id, label: t(`sunMoon.events.${id}`), value: moonAll(id), numeric: true })),
      ]
    : undefined

  return (
    <ToolLayout
      pictures
      testId="nav-sun-moon"
      form={
        <>
          <FormGroup title={t('sunMoon.dayTitle')}>
            <div className="flex items-end gap-2">
              <IconButton icon={ChevronLeft} label={t('sunMoon.previous')} disabled={!date} onClick={() => date && setDate(addDaysYmd(date, -1))} data-testid="nav-day-back" />
              <DateField label={t('time.date')} value={date} onChange={setDate} quick={['today']} today={todayYmd(new Date(), 'utc')} className="min-w-0 flex-1" />
              <IconButton icon={ChevronRight} label={t('sunMoon.next')} disabled={!date} onClick={() => date && setDate(addDaysYmd(date, 1))} data-testid="nav-day-next" />
            </div>
            <Segmented
              label={t('sunMoon.clockLabel')}
              fullWidth
              options={(['utc', 'zone', 'lmt'] as const).map((value) => ({ value, label: t(`time.modes.${value}`) }))}
              value={mode}
              onChange={(v) => {
                setMode(v)
                remember({ timeMode: v })
              }}
            />
            {mode === 'zone' ? <ParsedField label={t('time.zd')} value={zd} onChange={setZd} parse={parseZoneDescription} field="zd" format={formatZoneDescription} hint={t('time.zdHint')} inputMode="text" testId="nav-zd" /> : null}
          </FormGroup>
          <PositionFields
            astro={astro}
            state={pos}
            onChange={(patch) => setPos((prev) => ({ ...prev, ...patch }))}
            onCommit={() => {
              const p = resolvePosition(pos)
              if (p.ok) remember({ lastDr: p.value })
            }}
          />
          {nav.heightOfEyeM ? (
            <FormGroup title={t('observation.hoe')}>
              <Toggle checked={eye} onChange={setEye} label={t('sunMoon.eye', { metres: nav.heightOfEyeM })} description={t('sunMoon.eyeHint')} />
            </FormGroup>
          ) : null}
        </>
      }
      result={
        <ResultPanel
          testId="nav-sun-moon-result"
          state={resultState(calc)}
          picture={
            day && ready ? (
              <Picture
              plain
              testId="nav-day-picture"
              title={t('sunMoon.dayPicture')}
              caption={t('sunMoon.dayCaption')}
              controls={
                <PlayerBar
                  player={player}
                  end={1440}
                  step={10}
                  valueText={t('sunMoon.moment', { time: hhmm(new Date(ready.start.getTime() + player.at * 60_000), ready.offset), sun: Math.round(sampleAt(day.curve, player.at, 'sun')), moon: Math.round(sampleAt(day.curve, player.at, 'moon')) })}
                />
              }
            >
              <DaySky day={day} at={player.at} label={t('sunMoon.dayLabel')} />
            </Picture>
            ) : undefined
          }
          label={t('sunMoon.result')}
          figure={
            day && ready ? (
              <HeroPair
                testId="nav-sun-moon-hero"
                label={t('sunMoon.result')}
                meta={clockName}
                items={
                  state === 'rises'
                    ? [
                        { value: all('sunrise'), label: t('sunMoon.events.sunrise') },
                        { value: all('sunset'), label: t('sunMoon.events.sunset') },
                      ]
                    : [{ value: state === 'alwaysAbove' ? '24h' : '0h', label: t(`sunMoon.${state === 'alwaysAbove' ? 'up' : 'down'}`) }]
                }
              />
            ) : undefined
          }
          stripFigure={day && ready ? `${all('sunrise')} / ${all('sunset')}` : undefined}
          facts={facts}
          steps={ready?.working}
          data={day ? { sunrise: day.sun.find((e) => e.id === 'sunrise')?.utc.toISOString(), sunset: day.sun.find((e) => e.id === 'sunset')?.utc.toISOString() } : undefined}
        >
          <p className="text-label text-text-muted">{t(eye ? 'sunMoon.noteEye' : 'sunMoon.note')}</p>
        </ResultPanel>
      }
      aside={
        day && ready ? (
          <Picture testId="nav-moon-picture" title={t(`sunMoon.phases.${day.phase.name}`)}>
              <div className="flex items-center gap-5">
                <MoonDisc phase={day.phase} south={ready.position.lat < 0} label={t(`sunMoon.phases.${day.phase.name}`)} className="size-28 shrink-0" />
                <p className="text-body text-text">
                  {t('sunMoon.phaseText', { lit: Math.round(day.phase.illuminated * 100), age: day.phase.ageDays.toFixed(1), next: t(`sunMoon.nextPhase.${day.phase.next.id}`), time: astro.formatUtc(new Date(Math.round(day.phase.next.utc.getTime() / 60_000) * 60_000)).replace(/:00 UTC/, ' UTC') })}
                </p>
              </div>
            </Picture>
        ) : undefined
      }
    />
  )
}

export default function SunMoonScreen() {
  return <WithAstro tool={SunMoonTool} testId="nav-sun-moon" />
}
