import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { HULLS, variantOf } from '@/domain/colregs/vessels'

import { Glow, GlowDefs } from '../../scene/Glow'
import { toScreen } from '../../scene/hulls'
import { polar, wedge } from '../../scene/polar'
import { ShipStage } from '../../scene/ShipStage'
import { delay } from './delay'
import { Head, Line, Pic, PlanShip, Words } from './Pic'

const LAND = 'var(--color-chart-land)'
const OTHER = 'var(--color-ship-other)'

/** Rule 1: from the high seas into a river. */
export function WatersFigure() {
  const { t } = useTranslation('colregs')
  return (
    <Pic label={t('figure.waters.label')}>
      <path d="M212 0 C200 34 236 54 224 82 C220 94 244 96 266 96 L360 92 V0 Z" fill={LAND} />
      <path d="M360 132 L266 132 C238 132 214 144 220 168 C226 190 206 204 214 220 H360 Z" fill={LAND} />
      <Line d="M70 150 C120 142 150 114 206 114 L330 112" />
      <Head x={340} y={112} course={90} wait={480} />
      <PlanShip x={62} y={152} course={82} />
      <path d="M236 88 V140" stroke="var(--color-text)" strokeWidth={1.5} strokeDasharray="3 4" />
      <Words x={24} y={42} strong>
        {t('figure.waters.sea')}
      </Words>
      <Words x={24} y={60} className="fill-text-muted">
        {t('figure.waters.rules')}
      </Words>
      <Words x={238} y={52} strong>
        {t('figure.waters.river')}
      </Words>
      <Words x={238} y={70} className="fill-text-muted">
        {t('figure.waters.local')}
      </Words>
    </Pic>
  )
}

/** Rule 5: what each means of look-out reaches. */
export function LookoutFigure() {
  const { t } = useTranslation('colregs')
  return (
    <Pic label={t('figure.lookout.label')} height={240}>
      <g transform="translate(130 120)">
        {([104, 70, 36] as const).map((r, i) => (
          <g key={r}>
            <circle r={r} fill="var(--color-accent)" opacity={0.07} />
            <circle r={r} pathLength={1} fill="none" stroke="var(--color-accent)" strokeWidth={1.6} className="pic-draw" style={delay((2 - i) * 140)} transform="rotate(-90)" />
          </g>
        ))}
        <PlanShip x={0} y={0} course={0} size={34} />
      </g>
      {(['radar', 'sight', 'hearing'] as const).map((id, i) => {
        const y = [52, 104, 156][i]!
        const from = [polar(41, 104), polar(76, 70), polar(121, 36)][i]!.split(' ').map(Number) as [number, number]
        return (
          <g key={id} className="pic-in" style={delay((2 - i) * 140 + 200)}>
            <path d={`M${130 + from[0]} ${120 + from[1]} L246 ${y}`} stroke="var(--color-text-faint)" strokeWidth={1} />
            <circle cx={130 + from[0]} cy={120 + from[1]} r={3} fill="var(--color-accent)" />
            <Words x={250} y={y - 1} strong>
              {t(`figure.lookout.${id}`)}
            </Words>
            <Words x={250} y={y + 15} fontSize={12} className="fill-text-muted">
              {t(`figure.lookout.${id}How`)}
            </Words>
          </g>
        )
      })}
    </Pic>
  )
}

/** Rule 6: the way she needs to stop against what can be seen. */
export function SpeedFigure() {
  const { t } = useTranslation('colregs')
  const [see, x] = [214, 58]
  return (
    <Pic label={t('figure.speed.label')} height={210}>
      <rect x={see} width={360 - see} height={210} fill="var(--color-surface)" opacity={0.75} />
      <path d={`M${see} 26 V210`} stroke="var(--color-text)" strokeWidth={1.5} strokeDasharray="3 4" />
      <Words x={see} y={18} textAnchor="middle" strong>
        {t('figure.speed.sight')}
      </Words>
      {(
        [
          ['fast', 72, 322],
          ['slow', 150, 156],
        ] as const
      ).map(([id, y, stop], i) => (
        <g key={id}>
          <Words x={24} y={y - 20}>
            <tspan className="font-strong">{t(`figure.speed.${id}`)}</tspan>
            <tspan dx={8} className="fill-text-muted">
              {t(`figure.speed.${id}Note`)}
            </tspan>
          </Words>
          <Line d={`M${x + 20} ${y} H${Math.min(stop, see)}`} strokeWidth={5} wait={i * 200} />
          {stop > see ? <Line d={`M${see} ${y} H${stop}`} strokeWidth={5} stroke="var(--color-status-overdue-solid)" wait={420} /> : null}
          <path d={`M${stop + 5} ${y - 10} V${y + 10}`} stroke={stop > see ? 'var(--color-status-overdue-solid)' : 'var(--color-accent)'} strokeWidth={3} strokeLinecap="round" className="pic-in" style={delay(700)} />
          <PlanShip x={x} y={y} course={90} />
          <Words x={x + 26} y={y + 24} fontSize={12} className="fill-text-muted">
            {t('figure.speed.stops')}
          </Words>
        </g>
      ))}
    </Pic>
  )
}

/** Rule 8: the same turn made in small steps and at once, as the other ship plots it on radar. */
export function PlotsFigure() {
  const { t } = useTranslation('colregs')
  const small = [
    [-62, -52],
    [-50, -43],
    [-39, -33.5],
    [-28.5, -23.5],
    [-18.5, -13],
    [-9.5, -1.5],
    [-1.5, 10.5],
  ]
  const large = [
    [-62, -52],
    [-50, -43],
    [-38, -34],
    [-33, -18.5],
    [-31, -2.5],
    [-29, 13.5],
    [-27, 29.5],
  ]
  return (
    <Pic label={t('figure.plots.label')} tone="night" height={228}>
      {([small, large] as const).map((dots, i) => (
        <g key={i} transform={`translate(${95 + i * 170} 104)`}>
          <circle r={80} fill="var(--color-night-low)" />
          {[27, 54, 80].map((r) => (
            <circle key={r} r={r} fill="none" stroke="var(--color-radar-ring)" />
          ))}
          <Line d={`M${dots.map((d) => d.join(' ')).join(' L')}`} stroke="var(--color-radar-echo)" strokeWidth={1.4} opacity={0.6} wait={i * 260} />
          {dots.map(([x, y], n) => (
            <circle key={n} cx={x} cy={y} r={n === dots.length - 1 ? 5 : 3} fill="var(--color-radar-echo)" className="pic-in" style={delay(i * 260 + n * 70)} />
          ))}
          <circle r={3.4} fill="var(--color-light-white)" />
          <Words y={102} textAnchor="middle" strong night>
            {t(i === 0 ? 'figure.plots.small' : 'figure.plots.large')}
          </Words>
          <Words y={118} textAnchor="middle" fontSize={12} night>
            {t(i === 0 ? 'figure.plots.smallNote' : 'figure.plots.largeNote')}
          </Words>
        </g>
      ))}
    </Pic>
  )
}

/** Rule 9: both keep to starboard, one warns before the bend. */
export function ChannelFigure() {
  const { t } = useTranslation('colregs')
  const middle = 'M-10 176 H96 C160 176 150 62 226 62 H370'
  return (
    <Pic label={t('figure.channel.label')} height={230} tone="land">
      <path d={middle} fill="none" stroke="var(--color-chart-sea)" strokeWidth={92} />
      <path d={middle} fill="none" stroke="var(--color-text-faint)" strokeWidth={1.4} strokeDasharray="6 6" />
      <Line d="M78 198 H100 C126 198 146 186 156 164" />
      <Head x={157} y={162} course={24} wait={500} />
      <Line d="M288 38 H226 C206 38 190 44 180 54" stroke={OTHER} wait={160} />
      <Head x={178} y={56} course={226} colour={OTHER} wait={640} />
      {[15, 24, 33].map((r, i) => (
        <circle key={r} cx={56} cy={198} r={r} fill="none" stroke="var(--color-accent)" strokeWidth={1.6} opacity={0.75 - i * 0.22} className="pic-in" style={delay(620 + i * 90)} />
      ))}
      <PlanShip x={56} y={198} course={90} />
      <PlanShip x={306} y={38} course={270} tone="other" />
      <Words x={14} y={92} strong>
        {t('figure.channel.blast')}
      </Words>
      <Words x={14} y={110} className="fill-text-muted">
        {t('figure.channel.blastNote')}
      </Words>
      <Words x={232} y={132} strong>
        {t('figure.channel.side')}
      </Words>
      <Words x={232} y={150} className="fill-text-muted">
        {t('figure.channel.both')}
      </Words>
    </Pic>
  )
}

/** Rule 10: two lanes, the zone between them, one ship that crosses and one that joins. */
export function SchemeFigure() {
  const { t } = useTranslation('colregs')
  const arrow = (x: number, y: number, dir: 1 | -1) => <path key={`${x} ${y}`} d={`M${x - dir * 20} ${y - 6} H${x} V${y - 12} L${x + dir * 16} ${y} L${x} ${y + 12} V${y + 6} H${x - dir * 20} Z`} fill="var(--color-chart-line)" opacity={0.75} />
  return (
    <Pic label={t('figure.scheme.label')} height={262}>
      <rect y={88} width={360} height={26} fill="var(--color-accent)" opacity={0.22} />
      <path d="M0 30 H360 M0 172 H360" stroke="var(--color-accent)" strokeWidth={1.4} strokeDasharray="8 6" opacity={0.7} />
      <path d="M0 262 V240 C70 226 130 250 200 238 C260 228 310 244 360 232 V262 Z" fill={LAND} />
      {[70, 300].map((x) => arrow(x, 59, -1))}
      {[120, 320].map((x) => arrow(x, 143, 1))}
      <Line d="M206 210 V22" />
      <Head x={206} y={14} course={0} wait={480} />
      <PlanShip x={206} y={204} course={0} />
      <PlanShip x={186} y={59} course={270} tone="other" size={34} />
      <Line d="M34 188 L90 158" stroke={OTHER} wait={200} />
      <PlanShip x={36} y={187} course={64} tone="other" size={34} />
      <Words x={12} y={106} strong>
        {t('figure.scheme.zone')}
      </Words>
      <Words x={218} y={196} strong>
        {t('figure.scheme.cross')}
      </Words>
      <Words x={218} y={212} fontSize={12} className="fill-text-muted">
        {t('figure.scheme.crossNote')}
      </Words>
      <Words x={12} y={214} strong>
        {t('figure.scheme.join')}
      </Words>
      <Words x={12} y={230} fontSize={12} className="fill-text-muted">
        {t('figure.scheme.joinNote')}
      </Words>
    </Pic>
  )
}

/** Rule 13: the sector from which every ship is overtaking. */
export function SternFigure() {
  const { t } = useTranslation('colregs')
  return (
    <Pic label={t('figure.stern.label')} height={250}>
      <g transform="translate(180 92)">
        <path d={wedge([112.5, 247.5], 148)} fill="var(--color-accent)" opacity={0.16} className="pic-in" />
        <Line d={`M0 0 L${polar(112.5, 148)}`} strokeWidth={1.6} />
        <Line d={`M0 0 L${polar(247.5, 148)}`} strokeWidth={1.6} />
        <path d="M-150 0 H150" stroke="var(--color-text-faint)" strokeDasharray="4 5" />
        <PlanShip x={0} y={0} course={0} tone="other" size={56} />
      </g>
      <Line d="M150 236 L158 196" wait={260} />
      <Head x={159} y={190} course={11} wait={560} />
      <PlanShip x={148} y={224} course={11} />
      <Words x={36} y={86} className="fill-text-muted" fontSize={12}>
        {t('figure.stern.beam')}
      </Words>
      <Words x={180} y={176} textAnchor="middle" strong>
        {t('figure.stern.sector')}
      </Words>
      <Words x={268} y={118} fontSize={12}>
        {t('figure.stern.angle')}
      </Words>
      <Words x={180} y={30} textAnchor="middle" className="fill-text-muted">
        {t('figure.stern.ahead')}
      </Words>
    </Pic>
  )
}

/** Rule 20: lights and shapes over one day. */
export function DayFigure() {
  const { t } = useTranslation('colregs')
  const id = useId()
  const [dawn, dusk] = [96, 264]
  return (
    <Pic label={t('figure.day.label')} tone="plain" height={196}>
      <defs>
        <linearGradient id={id}>
          <stop offset="0" stopColor="var(--color-night)" />
          <stop offset="0.2" stopColor="var(--color-night-low)" />
          <stop offset="0.32" stopColor="var(--color-sky-low)" />
          <stop offset="0.5" stopColor="var(--color-sky-high)" />
          <stop offset="0.68" stopColor="var(--color-sky-low)" />
          <stop offset="0.8" stopColor="var(--color-night-low)" />
          <stop offset="1" stopColor="var(--color-night)" />
        </linearGradient>
      </defs>
      <rect width={360} height={64} fill={`url(#${id})`} />
      <circle cx={180} cy={30} r={11} fill="var(--color-light-yellow)" />
      {[
        [26, 18],
        [54, 38],
        [16, 46],
        [330, 20],
        [308, 40],
        [346, 48],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={1.4} fill="var(--color-light-white)" />
      ))}
      {[dawn, dusk].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 52 V160`} stroke="var(--color-text-faint)" strokeDasharray="3 4" />
          <Words x={x} y={176} textAnchor="middle" fontSize={12} className="fill-text-muted">
            {t(i === 0 ? 'figure.day.sunrise' : 'figure.day.sunset')}
          </Words>
        </g>
      ))}
      <Line d={`M14 104 H${dawn - 8}`} strokeWidth={9} />
      <Line d={`M${dusk + 8} 104 H346`} strokeWidth={9} wait={260} />
      <Line d={`M${dawn + 8} 143 H${dusk - 8}`} strokeWidth={9} stroke={OTHER} wait={130} />
      <path d={`M${dawn + 14} 104 H${dusk - 12}`} stroke="var(--color-accent)" strokeWidth={4} strokeDasharray="1 9" strokeLinecap="round" />
      <Words x={12} y={90} strong>
        {t('figure.day.lights')}
      </Words>
      <Words x={180} y={92} textAnchor="middle" fontSize={12}>
        {t('figure.day.fog')}
      </Words>
      <Words x={180} y={130} textAnchor="middle" strong>
        {t('figure.day.shapes')}
      </Words>
    </Pic>
  )
}

/** Rule 31: a seaplane on the water, from above. */
export function SeaplaneFigure() {
  const { t } = useTranslation('colregs')
  const id = useId()
  return (
    <Pic label={t('figure.seaplane.label')} tone="night" height={210}>
      <defs>
        <GlowDefs id={id} />
      </defs>
      <g transform="translate(180 104)">
        <g fill="var(--color-night-low)" stroke="var(--color-radar-ring)" strokeWidth={1.4} strokeLinejoin="round">
          <path d="M-104 -14 Q0 -26 104 -14 L104 0 Q0 2 -104 0 Z" />
          <path d="M-34 60 H34 V70 H-34 Z" />
          <path d="M0 -62 C9 -62 11 -40 11 -20 L6 66 Q0 74 -6 66 L-11 -20 C-11 -40 -9 -62 0 -62 Z" />
        </g>
        <Glow id={id} colour="red" r={4} x={-104} y={-7} />
        <Glow id={id} colour="green" r={4} x={104} y={-7} />
        <Glow id={id} colour="white" r={4} x={0} y={-52} />
        <Glow id={id} colour="white" r={4} x={0} y={70} />
      </g>
      <Words x={76} y={134} textAnchor="middle" night>
        {t('figure.seaplane.wing')}
      </Words>
      <Words x={284} y={134} textAnchor="middle" night>
        {t('figure.seaplane.wing')}
      </Words>
      <Words x={180} y={20} textAnchor="middle" night strong>
        {t('figure.seaplane.near')}
      </Words>
    </Pic>
  )
}

/** Rule 36: the searchlight shows the danger, not the other bridge. */
export function SearchlightFigure() {
  const { t } = useTranslation('colregs')
  const id = useId()
  return (
    <Pic label={t('figure.searchlight.label')} tone="night" height={220}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={92} y1={150} x2={250} y2={64}>
          <stop offset="0" stopColor="var(--color-light-white)" stopOpacity={0.75} />
          <stop offset="1" stopColor="var(--color-light-white)" stopOpacity={0.08} />
        </linearGradient>
      </defs>
      <path d="M92 150 L236 40 L268 92 Z" fill={`url(#${id})`} className="pic-in" style={delay(200)} />
      <path d="M232 66 l10 -14 14 2 12 14 -4 14 -18 4 -14 -8 Z" fill="var(--color-ship-shade)" stroke="var(--color-light-white)" strokeWidth={1.4} />
      <PlanShip x={84} y={156} course={60} />
      <PlanShip x={268} y={172} course={330} tone="other" />
      <Words x={250} y={28} textAnchor="middle" night strong>
        {t('figure.searchlight.danger')}
      </Words>
      <Words x={64} y={200} textAnchor="middle" night>
        {t('figure.searchlight.you')}
      </Words>
      <Words x={264} y={212} textAnchor="middle" night>
        {t('figure.searchlight.her')}
      </Words>
    </Pic>
  )
}

const LONG = variantOf('power', 'long')

/** Annex I: the distances between the masthead lights, on the ship herself. */
export function PositionsFigure() {
  const { t } = useTranslation('colregs')
  const { fore, aft, deck } = HULLS[LONG.hull]
  const [f, a, foot] = [toScreen(fore, 90), toScreen(aft ?? fore, 90), toScreen({ f: fore.f, s: 0, u: deck }, 90)]
  const ink = 'var(--color-light-white)'
  const mark = { fill: 'none', stroke: ink, strokeWidth: 0.4 }
  return (
    <div className="mx-auto h-64 w-full max-w-[560px] overflow-hidden rounded-inner medium:h-72">
      <ShipStage variant={LONG} aspect={90} lit label={t('figure.positions.label')}>
        <g className="fill-light-white" fontSize={4} fontWeight={600}>
          <path d={`M${a.x} ${a.y} H${f.x + 7}`} strokeDasharray="1 1.4" {...mark} />
          <path d={`M${f.x + 5} ${a.y + 0.6} V${f.y - 0.6} M${f.x + 3.8} ${a.y + 2} l1.2 -1.4 1.2 1.4 M${f.x + 3.8} ${f.y - 2} l1.2 1.4 1.2 -1.4`} {...mark} />
          <text x={f.x + 3} y={(a.y + f.y) / 2 + 1.4} textAnchor="end">
            {t('figure.positions.higher')}
          </text>
          <path d={`M${f.x + 5} ${f.y + 1} V${foot.y} M${f.x + 3.8} ${f.y + 2.4} l1.2 -1.4 1.2 1.4 M${f.x + 3.8} ${foot.y - 1.4} l1.2 1.4 1.2 -1.4`} {...mark} />
          <text x={f.x + 3} y={(f.y + foot.y) / 2 + 1} textAnchor="end">
            {t('figure.positions.hull')}
          </text>
          <path d={`M${f.x} ${a.y - 1.4} V${f.y - 2}`} {...mark} />
          <text x={(a.x + f.x) / 2} y={a.y - 1.8} textAnchor="middle">
            {t('figure.positions.apart')}
          </text>
        </g>
      </ShipStage>
    </div>
  )
}

/** Annex II: pairs of lights of fishing vessels close together. */
export function PairsFigure() {
  const { t } = useTranslation('colregs')
  const id = useId()
  const pairs = [
    ['shooting', 'white', 'white'],
    ['hauling', 'white', 'red'],
    ['fast', 'red', 'red'],
    ['seiner', 'yellow', 'yellow'],
  ] as const
  return (
    <Pic label={t('figure.pairs.label')} tone="night" height={196}>
      <defs>
        <GlowDefs id={id} />
      </defs>
      {pairs.map(([name, top, low], i) => (
        <g key={name} transform={`translate(${46 + i * 89.5} 0)`}>
          <path d="M0 26 V130" stroke="var(--color-radar-ring)" strokeWidth={2} />
          <g className="pic-in" style={delay(i * 110)}>
            <Glow id={id} colour={top} r={6} y={46} />
            <Glow id={id} colour={low} r={6} y={92} />
          </g>
          <Words y={156} textAnchor="middle" night strong fontSize={12.5}>
            {t(`figure.pairs.${name}`)}
          </Words>
          <Words y={173} textAnchor="middle" night fontSize={11.5}>
            {t(`figure.pairs.${name}Note`)}
          </Words>
        </g>
      ))}
    </Pic>
  )
}

