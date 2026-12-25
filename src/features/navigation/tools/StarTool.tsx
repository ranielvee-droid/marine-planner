import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { Button, InlineNotice, Segmented, Slider } from '@/design/components'
import { Moon, Sunrise } from '@/design/icons'
import { todayYmd } from '@/domain/ymd'
import type { SkyBody } from '@/lib/astro'

import type { Astro } from '../astro'
import { useBodyName } from '../bodies'
import { DataTable } from '../components/DataTable'
import { HeroPair } from '../components/HeroPair'
import { FormGroup, PositionFields, TimeFields } from '../components/inputs'
import { ResultPanel } from '../components/result'
import { ToolLayout } from '../components/ToolLayout'
import { WithAstro } from '../components/WithAstro'
import { useDebounced, useNavSettings } from '../hooks'
import { demoPosition, initialPosition, initialTime, lonOrNull, nowIn, resolvePosition, type PositionState, type TimeState, utcUsed } from '../inputs'
import { DEMO, isDemo } from '../model'
import { formatClock, formatZoneDescription } from '../parse'
import { Picture } from '../pictures/Picture'
import { SkyChart } from '../pictures/SkyChart'
import { computeStars, starTime, type StarsForm } from '../toolCalc'
import { resultState } from '../working'

function StarTool({ astro }: { astro: Astro }) {
  const { t } = useTranslation('navigation')
  const { nav, remember, zoneOffsetMinutes } = useNavSettings()
  const bodyName = useBodyName(astro)
  const location = useLocation()
  const [demo] = useState(() => isDemo(location.search))
  const D = DEMO.stars
  const [time, setTime] = useState<TimeState>(() => {
    const base = initialTime(nav, zoneOffsetMinutes, todayYmd(new Date(), 'utc'), formatZoneDescription)
    return demo ? { ...base, mode: 'utc', date: D.date, clock: D.clock } : base
  })
  const [pos, setPos] = useState<PositionState>(() => (demo ? demoPosition(D.lat, D.lon, astro.formatDM) : initialPosition(nav, (d) => astro.formatDM(d))))
  const [shift, setShift] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [show, setShow] = useState<'sights' | 'all'>('sights')
  const [noTwilight, setNoTwilight] = useState(false)
  const form = useDebounced<StarsForm>(useMemo(() => ({ time, pos }), [time, pos]))
  const calc = useMemo(() => computeStars(astro, form, shift, nav.dut1Seconds), [astro, form, shift, nav.dut1Seconds])
  const ready = calc.status === 'ready' ? calc : null

  const place = resolvePosition(pos)
  const twilight = (when: 'dawn' | 'dusk'): void => {
    if (!place.ok || !time.date) return
    const utc = starTime(astro, when, time.date, place.value)
    setNoTwilight(!utc)
    if (!utc) return
    const local = nowIn(time, place.value.lon, utc)
    setTime((prev) => ({ ...prev, date: local.date, clock: formatClock(local.seconds), chrono: '' }))
    setShift(0)
  }
  const name = (b: SkyBody): string => bodyName(b.body)
  const [low, high] = astro.SIGHT_ALTITUDES
  const list = ready ? ready.sky.filter((b) => (show === 'all' ? true : b.altitude >= low && b.altitude <= high && b.body !== 'sun')) : []
  const chosen = new Set(ready?.best.map((b) => b.body))
  const one = ready?.sky.find((b) => b.body === picked)
  const light = ready ? (ready.sunAltitude > -0.8 ? 'day' : ready.sunAltitude > -6 ? 'bright' : ready.sunAltitude < -12 ? 'dark' : null) : null
  const alt = (b: SkyBody): string => `${b.altitude.toFixed(0)}°`
  const az = (b: SkyBody): string => `${String(Math.round(b.azimuth) % 360).padStart(3, '0')}°`

  return (
    <ToolLayout
      pictures
      testId="nav-stars"
      form={
        <>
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
          <TimeFields state={time} onChange={(p) => setTime((prev) => ({ ...prev, ...p }))} lon={lonOrNull(pos)} utcText={utcUsed(astro, time, lonOrNull(pos))} onModeChange={(timeMode) => remember({ timeMode })} title={t('stars.timeTitle')} />
          <FormGroup title={t('stars.twilightTitle')} description={t('stars.twilightHint')}>
            <div className="flex flex-wrap gap-3">
              <Button variant="tonal" leadingIcon={Sunrise} disabled={!place.ok || !time.date} onClick={() => twilight('dawn')} data-testid="nav-stars-dawn">
                {t('stars.dawn')}
              </Button>
              <Button variant="tonal" leadingIcon={Moon} disabled={!place.ok || !time.date} onClick={() => twilight('dusk')} data-testid="nav-stars-dusk">
                {t('stars.dusk')}
              </Button>
            </div>
            {noTwilight ? <InlineNotice compact>{t('stars.noTwilight')}</InlineNotice> : null}
          </FormGroup>
        </>
      }
      result={
        <ResultPanel
          testId="nav-stars-result"
          state={resultState(calc)}
          picture={
            ready ? (
              <Picture
              plain
            testId="nav-sky-picture"
            title={t('stars.chartTitle')}
            caption={t('stars.chartCaption')}
            controls={
              <>
                <p className="text-body text-text" aria-live="polite" data-testid="nav-star-picked">
                  {one ? t('stars.picked', { body: name(one), altitude: alt(one), bearing: az(one) }) : t('stars.pickHint')}
                </p>
                <Slider label={t('stars.shift')} min={-90} max={90} step={5} origin={0} value={shift} onChange={setShift} ticks={[0]} valueText={t('stars.shiftValue', { minutes: shift > 0 ? `+${shift}` : shift < 0 ? `−${-shift}` : '0', time: astro.formatUtc(ready.utc).slice(-12, -7) })} data-testid="nav-stars-shift" />
              </>
            }
          >
            <SkyChart sky={ready.sky} best={ready.best} picked={picked} onPick={setPicked} names={name} words={{ label: t('stars.chartLabel', { count: ready.sky.length }), n: t('fields.north'), e: t('fields.east'), s: t('fields.south'), w: t('fields.west') }} />
          </Picture>
            ) : undefined
          }
          label={t('stars.result')}
          value={ready && !ready.best.length ? '0' : undefined}
          figure={ready?.best.length ? <HeroPair testId="nav-stars-hero" label={t('stars.result')} meta={astro.formatUtc(ready.utc)} items={ready.best.map((b) => ({ value: az(b), label: `${name(b)}, ${alt(b)}` }))} /> : undefined}
          stripFigure={ready?.best.map(name).join(', ')}
          warnings={light && ready ? [t(`stars.${light}`)] : undefined}
          steps={ready?.working}
          data={ready ? { best: ready.best.map((b) => b.body).join(','), count: ready.sky.length } : undefined}
        >
          <p className="text-label text-text-muted">{t('stars.note')}</p>
          <Segmented
            label={t('stars.show')}
            fullWidth
            options={[
              { value: 'sights', label: t('stars.sights') },
              { value: 'all', label: t('stars.all') },
            ]}
            value={show}
            onChange={setShow}
          />
          <DataTable
            testId="nav-stars-table"
            caption={t('stars.count', { count: list.length })}
            head={[t('stars.name'), t('stars.altitude'), t('stars.bearing'), t('stars.magnitude')]}
            rows={list.map((b) => ({ key: b.body, strong: chosen.has(b.body), cells: [name(b), alt(b), az(b), b.mag === undefined || b.body === 'sun' || b.body === 'moon' ? '' : b.mag.toFixed(1).replace('-', '−')] }))}
          />
        </ResultPanel>
      }
    />
  )
}

export default function StarScreen() {
  return <WithAstro tool={StarTool} testId="nav-stars" />
}
