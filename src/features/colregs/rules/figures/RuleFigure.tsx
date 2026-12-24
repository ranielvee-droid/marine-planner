import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type FogSector, fogMeeting, fogSector, runFog, shipsOf } from '@/domain/colregs/encounter'
import { type VesselType, variantOf } from '@/domain/colregs/vessels'

import { ArcPlan } from '../../scene/ArcPlan'
import { MiniEncounter } from '../../scene/MiniEncounter'
import { RadarScope } from '../../scene/RadarScope'
import { BlastsFigure, DatesFigure, EquipmentFigure, FleetFigure, LadderFigure, PitchFigure, RangesFigure, SectionsFigure, SignalsFigure, StepsFigure, VesselFigure, WindFigure } from './boards'
import { ChannelFigure, DayFigure, LookoutFigure, PairsFigure, PlotsFigure, PositionsFigure, SchemeFigure, SeaplaneFigure, SearchlightFigure, SpeedFigure, SternFigure, WatersFigure } from './charts'
import { DistressFigure } from './DistressFigure'

/** Rule 19: the contact can be pulled round the own ship. */
function FogFigure() {
  const { t } = useTranslation('colregs')
  const [bearing, setBearing] = useState(40)
  const run = useMemo(() => {
    const { own, other } = shipsOf(fogMeeting(bearing))
    return runFog(own, other, 'nobody')
  }, [bearing])
  const sector: FogSector = fogSector(bearing)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-center rounded-inner bg-night">
        <RadarScope run={run} at={0} rate={1} playing={false} label={t('fog.scope')} words={{ avoid: t(`fog.avoid.${sector}`), forward: t('fog.forward'), abaft: t('fog.abaft'), handle: t('fog.handle') }} onBearing={setBearing} className="max-w-96" />
      </div>
      <p className="text-body text-text" aria-live="polite">
        <span className="font-strong">{t(`fog.verdict.${sector}.title`)}.</span> {t('figure.fog.pull')}
      </p>
    </div>
  )
}

const ARC_SHIP = variantOf('power', 'long')

function ArcsFigure() {
  const { t } = useTranslation('colregs')
  return <ArcPlan hull={ARC_SHIP.hull} lights={ARC_SHIP.lights} aspect={null} label={t('figure.arcs.label')} className="mx-auto max-w-96" />
}

const VESSEL_RULES: Record<string, VesselType> = { '23': 'power', '24': 'tow', '25': 'sail', '26': 'trawl', '27': 'ram', '28': 'cbd', '29': 'pilot', '30': 'anchor' }

/** The picture of a rule card. */
export function RuleFigure({ id }: { id: string }) {
  const vessel = VESSEL_RULES[id]
  if (vessel) return <VesselFigure type={vessel} />
  switch (id) {
    case '1':
      return <WatersFigure />
    case '2':
      return <StepsFigure />
    case '3':
      return <FleetFigure />
    case '4':
      return <SectionsFigure current="any" />
    case '5':
      return <LookoutFigure />
    case '6':
      return <SpeedFigure />
    case '7':
      return <MiniEncounter preset="crossingStarboard" policy="nobody" />
    case '8':
      return <PlotsFigure />
    case '9':
      return <ChannelFigure />
    case '10':
      return <SchemeFigure />
    case '11':
      return <SectionsFigure current="sight" />
    case '12':
      return <WindFigure />
    case '13':
      return <SternFigure />
    case '14':
      return <MiniEncounter preset="headOn" />
    case '15':
      return <MiniEncounter preset="crossingStarboard" />
    case '16':
      return <MiniEncounter preset="overtaking" />
    case '17':
      return <MiniEncounter preset="crossingPort" policy="oneFails" />
    case '18':
      return <LadderFigure />
    case '19':
      return <FogFigure />
    case '20':
      return <DayFigure />
    case '21':
      return <ArcsFigure />
    case '22':
      return <RangesFigure />
    case '31':
      return <SeaplaneFigure />
    case '32':
      return <BlastsFigure />
    case '33':
      return <EquipmentFigure />
    case '34':
      return <SignalsFigure ids={['toStarboard', 'toPort', 'astern', 'doubt']} />
    case '35':
      return <SignalsFigure ids={['making', 'stopped', 'hampered', 'anchorBell', 'anchorGong']} />
    case '36':
      return <SearchlightFigure />
    case '37':
      return <DistressFigure few />
    case '38':
      return <DatesFigure current="force" />
    case '39-41':
      return <DatesFigure current="audit" />
    case 'I':
      return <PositionsFigure />
    case 'II':
      return <PairsFigure />
    case 'III':
      return <PitchFigure />
    case 'IV':
      return <DistressFigure />
    default:
      return null
  }
}
