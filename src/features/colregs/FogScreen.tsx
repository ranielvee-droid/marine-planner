import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { haptics } from '@/data/platform/haptics'
import { Button, Card, CardTitle, Figures, PageContainer, PillGroup, Slider } from '@/design/components'
import { ScrollText } from '@/design/icons'
import { type FogSector, POLICIES, type Policy, fogMeeting, fogSector, runFog, shipsOf } from '@/domain/colregs/encounter'

import { momentText } from './encounterWords'
import { EventSteps } from './EventSteps'
import { rulePath } from './model'
import { PlayerBar } from './scene/PlayerBar'
import { RadarScope } from './scene/RadarScope'
import { usePlayer } from './scene/usePlayer'

const PLACES = { portBow: -40, starboardBow: 40, starboardAft: 125, astern: 180, portAft: -125 } as const
type Place = keyof typeof PLACES
const SECONDS = 13
const POINTS = ['speed', 'engines', 'both', 'signal'] as const

/** Restricted visibility (`/study/colregs/fog`): a contact found by radar alone, and the turns of Rule 19(d). */
export default function FogScreen() {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const [bearing, setBearing] = useState<number>(PLACES.starboardBow)
  const [policy, setPolicy] = useState<Policy>('rules')
  const { own, other } = useMemo(() => shipsOf(fogMeeting(bearing)), [bearing])
  const run = useMemo(() => runFog(own, other, policy), [own, other, policy])
  const rate = run.end / SECONDS
  const player = usePlayer({ end: run.end, rate, step: 1 })
  const { at } = player
  const sector: FogSector = fogSector(bearing)
  const place = (Object.keys(PLACES) as Place[]).find((id) => PLACES[id] === bearing) ?? ''
  const go = (next: number): void => {
    if (fogSector(next) !== sector) void haptics.selection()
    player.seek(0)
    setBearing(next)
  }
  const side = bearing === 0 || Math.abs(bearing) === 180 ? '' : ` ${t(bearing > 0 ? 'encounter.facts.starboard' : 'encounter.facts.port')}`
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="fog" data-sector={sector}>
      <PillGroup<Place | ''> label={t('fog.places')} options={(Object.keys(PLACES) as Place[]).map((id) => ({ value: id, label: t(`fog.place.${id}`) }))} value={place} onChange={(id) => (id ? go(PLACES[id]) : undefined)} layout="auto" testId="fog-places" />
      <div className="grid grid-cols-1 items-start gap-4 expanded:grid-cols-[minmax(0,1fr)_minmax(300px,38%)] expanded:gap-5 low:grid-cols-1">
        <Card as="section" padding="none" className="min-w-0 overflow-hidden expanded:sticky expanded:top-0 low:static low:grid low:grid-cols-[minmax(0,1fr)_minmax(264px,38%)]" aria-label={t('fog.scope')}>
          <div className="flex justify-center bg-night">
            <RadarScope
              run={run}
              at={at}
              rate={rate}
              playing={player.playing}
              label={t('fog.scope')}
              words={{ avoid: t(`fog.avoid.${sector}`), forward: t('fog.forward'), abaft: t('fog.abaft'), handle: t('fog.handle') }}
              onBearing={go}
              className="max-w-[min(100%,max(300px,calc(100dvh-392px)))] low:max-w-[max(240px,calc(100dvh-104px))]"
            />
          </div>
          <div className="flex flex-col gap-2 px-5 pt-3 pb-4 low:justify-between">
            <p className="min-h-12 text-body-lg text-pretty text-text" aria-live="polite" data-testid="fog-caption">
              <Figures text={at === 0 ? t('fog.ready') : momentText(t, run, at, true)} />
            </p>
            <PlayerBar player={player} end={run.end} step={0.25} valueText={t('unit.minutes', { count: Math.round(at) })} ticks={run.events.filter((e) => e.at > 0).map((e) => e.at)} />
          </div>
        </Card>
        <div className="flex min-w-0 flex-col gap-4 expanded:gap-5">
          <Card as="section" aria-labelledby="fog-verdict" className="flex flex-col gap-3">
            <div>
              <h2 id="fog-verdict" className="text-headline font-strong text-text" data-testid="fog-verdict">
                {t(`fog.verdict.${sector}.title`)}
              </h2>
              <p className="mt-1 max-w-[60ch] text-body text-text-muted">{t(`fog.verdict.${sector}.body`)}</p>
            </div>
            <Slider label={t('fog.bearing')} min={-180} max={180} origin={0} value={bearing} onChange={go} valueText={`${Math.abs(bearing)}°${side}`} ticks={[-90, 0, 90]} data-testid="fog-bearing" />
            <div>
              <Button variant="tonal" leadingIcon={ScrollText} onClick={() => void navigate(rulePath('19'))} data-testid="fog-rule">
                {t('openRule', { rule: 19 })}
              </Button>
            </div>
          </Card>
          <Card as="section" aria-labelledby="fog-policy" className="flex flex-col gap-3">
            <CardTitle id="fog-policy" as="h2">
              {t('encounter.happens')}
            </CardTitle>
            <PillGroup<Policy>
              label={t('encounter.happens')}
              options={POLICIES.map((id) => ({ value: id, label: t(`fog.policy.${id}`) }))}
              value={policy}
              onChange={(id) => {
                player.seek(0)
                setPolicy(id)
              }}
              testId="fog-policy"
            />
            <EventSteps run={run} at={at} onSeek={player.seek} fog />
          </Card>
          <Card as="section" aria-labelledby="fog-points" className="flex flex-col gap-2">
            <CardTitle id="fog-points" as="h2">
              {t('fog.pointsTitle')}
            </CardTitle>
            <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-body text-text marker:text-accent">
              {POINTS.map((id) => (
                <li key={id}>{t(`fog.points.${id}`)}</li>
              ))}
            </ul>
          </Card>
          <p className="max-w-[68ch] px-1 text-label text-text-muted">
            <Figures text={t('fog.disclaimer')} />
          </p>
        </div>
      </div>
    </PageContainer>
  )
}
