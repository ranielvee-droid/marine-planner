import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Figures } from '@/design/components'
import { MEETINGS, type Meeting, type Policy, type PresetId, runEncounter, shipsOf } from '@/domain/colregs/encounter'

import { eventSignal, miles, momentText } from '../encounterWords'
import { PlayerBar } from './PlayerBar'
import { SeaChart } from './SeaChart'
import { usePlayer } from './usePlayer'

const SECONDS = 11

/** One meeting that plays in place, inside a rule card or after a quiz answer. */
export function MiniEncounter({ preset, meeting, policy = 'rules', chartClass = 'h-72' }: { preset?: PresetId; meeting?: Meeting; policy?: Policy; chartClass?: string }) {
  const { t } = useTranslation('colregs')
  const from = meeting ?? MEETINGS[preset ?? 'crossingStarboard']
  const run = useMemo(() => {
    const { own, other } = shipsOf(from)
    return runEncounter(own, other, policy)
  }, [from, policy])
  const rate = run.end / SECONDS
  const player = usePlayer({ end: run.end, rate, step: 1 })
  const { at } = player
  return (
    <div className="flex flex-col gap-3">
      <SeaChart
        run={run}
        at={at}
        rate={rate}
        label={t('encounter.chart')}
        names={{ own: t('encounter.you'), other: t('encounter.her') }}
        closest={miles(t, run.closest.range)}
        scaleLabel={t('unit.mile')}
        blasts={run.events.flatMap((e) => (eventSignal(e) && e.who ? [{ at: e.at, who: e.who }] : []))}
        className={`rounded-inner ${chartClass}`}
      />
      <p className="min-h-12 text-body text-pretty text-text" aria-live="polite">
        <Figures text={momentText(t, run, at)} />
      </p>
      <PlayerBar player={player} end={run.end} step={0.25} valueText={t('unit.minutes', { count: Math.round(at) })} ticks={run.events.filter((e) => e.at > 0).map((e) => e.at)} />
    </div>
  )
}
