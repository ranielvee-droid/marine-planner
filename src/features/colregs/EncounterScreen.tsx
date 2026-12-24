import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'

import { haptics } from '@/data/platform/haptics'
import { Button, Card, CardTitle, Figures, PageContainer, PillGroup, Slider, StatusChip, Toggle } from '@/design/components'
import { cn } from '@/design/cn'
import { ScrollText, TriangleAlert } from '@/design/icons'
import { MEETINGS, type Meeting, POLICIES, PRESETS, type Policy, type PresetId, RANGE_LIMITS, bearingTo, collisionCourse, norm360, runEncounter, sampleAt, shipsOf, situation } from '@/domain/colregs/encounter'
import { norm180, variantOf } from '@/domain/colregs/vessels'

import { EVEN_FIGURES } from '@/features/study/format'

import { approachText, eventSignal, isSteady, miles, momentText, verdictKey } from './encounterWords'
import { EventSteps } from './EventSteps'
import { useSceneWords } from './lightWords'
import { rulePath } from './model'
import { BridgeView } from './scene/BridgeView'
import { PlayerBar } from './scene/PlayerBar'
import { SeaChart } from './scene/SeaChart'
import { usePlayer } from './scene/usePlayer'
import { useEventSounds } from './useEventSounds'

const SPEEDS = [4, 24] as const
/** A run takes this many seconds, however long it is at sea. */
const SECONDS = 13

const isPreset = (value: string | null): value is PresetId => (PRESETS as readonly unknown[]).includes(value)

/**
 * The encounter simulator (`/study/colregs/encounter`): two power-driven vessels in sight of one another. Move her,
 * turn her, choose who does what, and play it: on the chart, from the bridge at night, and step by step in words.
 */
export default function EncounterScreen() {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const words = useSceneWords()
  const asked = params.get('meet')
  const [meeting, setMeeting] = useState<Meeting>(MEETINGS[isPreset(asked) ? asked : 'crossingStarboard'])
  const [policy, setPolicy] = useState<Policy>('rules')
  const [dragging, setDragging] = useState(false)
  const [sound, setSound] = useState(false)

  const { own, other } = useMemo(() => shipsOf(meeting), [meeting])
  const now = useMemo(() => situation(own, other), [own, other])
  // The full search for a manoeuvre waits until the finger lifts.
  const run = useMemo(() => runEncounter(own, other, dragging ? 'nobody' : policy), [own, other, policy, dragging])
  const rate = run.end / SECONDS
  const player = usePlayer({ end: run.end, rate, step: 1 })
  useEventSounds(run, player, sound)

  const change = (next: Partial<Meeting>): void => {
    player.seek(0)
    setMeeting((m) => ({ ...m, ...next }))
  }
  const clamp = (value: number, [min, max]: readonly [number, number]): number => Math.max(min, Math.min(max, value))
  // Seen from astern she may be caught up with; where that cannot happen, she can still come across the bow.
  const onto = (now.kind === 'overtaking' ? collisionCourse(own, meeting.bearing, meeting.speed, true) : null) ?? collisionCourse(own, meeting.bearing, meeting.speed)
  const preset = PRESETS.find((id) => MEETINGS[id] === meeting) ?? ''

  const { at } = player
  const [ownNow, otherNow] = [sampleAt(run.own, at), sampleAt(run.other, at)]
  const first = bearingTo(own, other)
  const bearing = bearingTo(ownNow, otherNow)
  const steady = isSteady(first, bearing)
  const caption = momentText(t, run, at)
  const blasts = useMemo(() => run.events.flatMap((e) => (eventSignal(e) && e.who ? [{ at: e.at, who: e.who }] : [])), [run])
  const verdict = verdictKey(now.kind, now.role)
  const lights = words(variantOf('power', 'long'), norm180(bearingTo(otherNow, ownNow) - otherNow.course), true)
  const degrees = (value: number): string => `${String(Math.round(norm360(value)) % 360).padStart(3, '0')}°`

  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="encounter" data-kind={now.kind} data-role={now.role}>
      <PillGroup<PresetId | ''>
        label={t('encounter.meetings')}
        options={PRESETS.map((id) => ({ value: id, label: t(`encounter.preset.${id}`) }))}
        value={preset}
        onChange={(id) => {
          if (id) change(MEETINGS[id])
        }}
        layout="auto"
        testId="encounter-presets"
      />
      {/* One column on phones, in the order set on each card; two columns from 840 dp. On a phone
          held sideways the chart and its controls stand side by side, so both are in view while it plays. */}
      <div className="grid grid-cols-1 items-start gap-4 expanded:grid-cols-[minmax(0,1fr)_minmax(300px,34%)] expanded:gap-5 low:grid-cols-1">
        <div className="contents min-w-0 expanded:flex expanded:flex-col expanded:gap-5 low:contents">
          <Card as="section" padding="none" className="order-1 min-w-0 overflow-hidden low:grid low:grid-cols-[minmax(0,1fr)_minmax(264px,38%)]" aria-label={t('encounter.chart')}>
            <SeaChart
              run={run}
              at={at}
              rate={rate}
              label={t('encounter.chart')}
              names={{ own: t('encounter.you'), other: t('encounter.her') }}
              closest={miles(t, run.closest.range)}
              scaleLabel={t('unit.mile')}
              blasts={blasts}
              dragging={dragging}
              onDrag={(on) => {
                setDragging(on)
                if (on) void haptics.selection()
              }}
              onMove={(b, range) => change({ bearing: Math.round(norm180(b)), range: Math.round(clamp(range, RANGE_LIMITS) * 10) / 10 })}
              onTurn={(course) => change({ course })}
              handles={{ move: t('encounter.move'), turn: t('encounter.turnHer') }}
              className="h-[clamp(300px,46dvh,460px)] expanded:h-[clamp(300px,calc(100dvh-392px),660px)] low:h-[max(240px,calc(100dvh-104px))]"
            />
            <div className="flex flex-col gap-2 px-5 pt-3 pb-4 low:justify-between">
              <p className="min-h-12 text-body-lg text-pretty text-text" aria-live="polite" data-testid="encounter-caption">
                <Figures text={at === 0 ? t(now.risk ? 'encounter.ready' : 'encounter.readyClear') : caption} />
              </p>
              <PlayerBar player={player} end={run.end} step={0.25} valueText={t('unit.minutes', { count: Math.round(at) })} ticks={run.events.filter((e) => e.at > 0).map((e) => e.at)} />
            </div>
          </Card>
          <Card as="section" aria-labelledby="encounter-bridge" className="order-4 flex min-w-0 flex-col gap-3">
            <CardTitle id="encounter-bridge" as="h2">
              {t('encounter.bridge')}
            </CardTitle>
            <BridgeView own={ownNow} other={otherNow} first={first} label={lights} mark={t('encounter.firstBearing')} className="h-44 expanded:h-52" />
            <p className="text-body text-text">
              {lights} <Figures text={t(run.collision && player.ended ? 'encounter.bearingEnd' : steady ? 'encounter.bearingSteady' : 'encounter.bearingChanges', { bearing: degrees(bearing) })} />
            </p>
          </Card>
        </div>

        <div className="contents min-w-0 expanded:flex expanded:flex-col expanded:gap-5 low:contents">
          <Card as="section" aria-labelledby="encounter-verdict" className="order-2 flex flex-col gap-3">
            <StatusChip kind={now.risk ? 'due' : 'ok'} icon={now.risk ? TriangleAlert : undefined} label={t(now.risk ? 'encounter.risk' : 'encounter.noRisk')} className="self-start" data-testid="encounter-risk" />
            <div>
              <h2 id="encounter-verdict" className="text-headline font-strong text-text" data-testid="encounter-verdict">
                {t(`encounter.verdict.${verdict}.title`)}
              </h2>
              <p className="mt-1 max-w-[60ch] text-body text-text-muted">
                <Figures text={t(`encounter.verdict.${verdict}.body`)} />
              </p>
            </div>
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2">
              {[
                { id: 'bearing', value: `${Math.abs(Math.round(now.bearing))}°`, note: now.bearing === 0 || Math.abs(Math.round(now.bearing)) === 180 ? '' : t(now.bearing > 0 ? 'encounter.facts.starboard' : 'encounter.facts.port') },
                { id: 'range', value: miles(t, now.range), note: '' },
                { id: 'cpa', value: miles(t, now.cpa), note: '' },
                { id: 'tcpa', value: approachText(t, now), note: '' },
              ].map((fact) => (
                <div key={fact.id} className="flex flex-col-reverse justify-end">
                  <dt className="text-label text-text-muted">{t(`encounter.facts.${fact.id}`)}</dt>
                  <dd className={cn('m-0 text-body-lg font-strong text-text', EVEN_FIGURES)}>
                    <Figures text={`${fact.value}${fact.note ? ` ${fact.note}` : ''}`} />
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              {now.risk ? (
                <Button variant="tonal" leadingIcon={ScrollText} onClick={() => void navigate(rulePath(String(now.rule)))} data-testid="encounter-rule">
                  {t('openRule', { rule: now.rule })}
                </Button>
              ) : (
                <Button variant="tonal" disabled={onto === null} onClick={() => onto !== null && change({ course: Math.round(onto) % 360 })} data-testid="encounter-collide">
                  {t('encounter.collide')}
                </Button>
              )}
            </div>
            {!now.risk && onto === null ? <p className="text-label text-text-muted">{t('encounter.tooSlow')}</p> : null}
          </Card>

          <Card as="section" aria-labelledby="encounter-policy" className="order-3 flex flex-col gap-3">
            <CardTitle id="encounter-policy" as="h2">
              {t('encounter.happens')}
            </CardTitle>
            <PillGroup<Policy>
              label={t('encounter.happens')}
              options={POLICIES.map((id) => ({ value: id, label: t(`encounter.policy.${id}`) }))}
              value={policy}
              onChange={(id) => {
                player.seek(0)
                setPolicy(id)
              }}
              testId="encounter-policy"
            />
            <EventSteps run={run} at={at} onSeek={player.seek} />
            <Toggle label={t('encounter.sound')} checked={sound} onChange={setSound} />
          </Card>

          <Card as="section" aria-labelledby="encounter-change" className="order-5 flex flex-col gap-2">
            <CardTitle id="encounter-change" as="h2">
              {t('encounter.change')}
            </CardTitle>
            <p className="text-body text-text-muted">{t('encounter.changeHint')}</p>
            <Slider
              label={t('encounter.slider.bearing')}
              min={-180}
              max={180}
              origin={0}
              value={Math.round(meeting.bearing)}
              onChange={(value) => change({ bearing: value })}
              valueText={`${Math.abs(meeting.bearing)}° ${meeting.bearing === 0 || Math.abs(meeting.bearing) === 180 ? '' : t(meeting.bearing > 0 ? 'encounter.facts.starboard' : 'encounter.facts.port')}`.trim()}
              data-testid="encounter-bearing"
            />
            <Slider label={t('encounter.slider.range')} min={RANGE_LIMITS[0]} max={RANGE_LIMITS[1]} step={0.1} value={meeting.range} onChange={(range) => change({ range })} valueText={miles(t, meeting.range)} />
            <Slider label={t('encounter.slider.course')} min={0} max={359} value={Math.round(meeting.course)} onChange={(course) => change({ course })} valueText={degrees(meeting.course)} data-testid="encounter-course" />
            <Slider label={t('encounter.slider.speed')} min={SPEEDS[0]} max={SPEEDS[1]} value={meeting.speed} onChange={(speed) => change({ speed })} valueText={t('unit.knots', { value: meeting.speed })} />
            <Slider label={t('encounter.slider.ownSpeed')} min={SPEEDS[0]} max={SPEEDS[1]} value={meeting.ownSpeed} onChange={(ownSpeed) => change({ ownSpeed })} valueText={t('unit.knots', { value: meeting.ownSpeed })} />
          </Card>
          <p className="order-6 max-w-[68ch] px-1 text-label text-text-muted">
            <Figures text={t('encounter.disclaimer')} />
          </p>
        </div>
      </div>
    </PageContainer>
  )
}
