import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Figures, IconButton, PillGroup } from '@/design/components'
import { cn } from '@/design/cn'
import { Pause, Play } from '@/design/icons'
import { SIGNALS, type SignalId, type SoundSignal, WHISTLES, signalSeconds } from '@/domain/colregs/signals'
import type { LightColour } from '@/domain/study'
import { VESSELS, type VesselType, variantOf } from '@/domain/colregs/vessels'

import { EVEN_FIGURES } from '@/features/study/format'

import { useSceneWords } from '../../lightWords'
import { LIGHT_VAR } from '../../scene/paint'
import { ShipStage } from '../../scene/ShipStage'
import { SignalBars } from '../../scene/SignalBars'
import { useSignalPlayer } from '../../useSignalPlayer'
import { delay } from './delay'
import { PlanShip } from './Pic'

/** Rule 2: what to do first, next, and only at last. */
export function StepsFigure() {
  const { t } = useTranslation('colregs')
  return (
    <ol className="m-0 flex list-none flex-col gap-2 p-0">
      {(['follow', 'allow', 'depart'] as const).map((id, i) => (
        <li key={id} className="pic-in rounded-inner bg-accent-muted px-4 py-3" style={{ ...delay(i * 140), marginInlineStart: `${i * 20}px` }}>
          <span className="block text-body font-strong text-text">{t(`figure.steps.${id}`)}</span>
          <span className="block text-label text-text-muted">{t(`figure.steps.${id}Note`)}</span>
        </li>
      ))}
    </ol>
  )
}

const FLEET: readonly [type: VesselType, as: string | undefined, aspect: number][] = [
  ['power', 'long', 48],
  ['sail', 'side', 52],
  ['trawl', 'making', 48],
  ['nuc', 'making', 48],
  ['ram', 'making', 48],
  ['cbd', undefined, 48],
]

/** Rule 3: the kinds of vessels the Rules speak of, by day. */
export function FleetFigure() {
  const { t } = useTranslation('colregs')
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 @md:grid-cols-3">
      {FLEET.map(([type, as, aspect], i) => (
        <li key={type} className="pic-in" style={delay(i * 60)}>
          <div className="h-28 overflow-hidden rounded-inner">
            <ShipStage variant={variantOf(type, as)} aspect={aspect} lit={false} label="" />
          </div>
          <p className="mt-1.5 text-label font-strong text-text">{t(`figure.fleet.${type}`)}</p>
        </li>
      ))}
    </ul>
  )
}

/** Rules 4 and 11: which Rules apply when. */
export function SectionsFigure({ current }: { current: 'any' | 'sight' }) {
  const { t } = useTranslation('colregs')
  const box = (id: 'any' | 'sight' | 'fog', className?: string) => (
    <div className={cn('rounded-inner px-4 py-4', id === current ? 'bg-accent text-on-accent' : 'bg-accent-muted text-text', className)}>
      <p className={cn('text-title font-strong', EVEN_FIGURES)}>
        <Figures text={t(`figure.sections.${id}`)} />
      </p>
      <p className={cn('mt-0.5 text-label', id === current ? 'text-on-accent' : 'text-text-muted')}>{t(`figure.sections.${id}Note`)}</p>
    </div>
  )
  return (
    <div className="grid grid-cols-2 gap-2">
      {box('any', 'col-span-2')}
      {box('sight')}
      {box('fog')}
    </div>
  )
}

const WIND = {
  different: [
    { x: 34, y: 96, course: 45, tack: 'port', gives: true },
    { x: 88, y: 96, course: 315, tack: 'starboard', gives: false },
  ],
  same: [
    { x: 92, y: 62, course: 268, tack: 'starboard', gives: true },
    { x: 70, y: 112, course: 318, tack: 'starboard', gives: false },
  ],
  unsure: [
    { x: 32, y: 108, course: 45, tack: 'port', gives: true },
    { x: 84, y: 54, course: 190, tack: 'port', gives: false },
  ],
} as const

/** Rule 12: three meetings under sail, the wind from the top of each picture. */
export function WindFigure() {
  const { t } = useTranslation('colregs')
  return (
    <div className="flex flex-col gap-2">
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 @sm:grid-cols-3">
        {(['different', 'same', 'unsure'] as const).map((id, n) => (
          <li key={id} className="pic-in flex items-center gap-3 @sm:flex-col @sm:items-stretch @sm:gap-1.5" style={delay(n * 120)}>
            <svg aria-hidden viewBox="0 0 120 136" className="block w-32 shrink-0 rounded-inner bg-chart-sea @sm:w-full">
              <path d="M60 8 V30 M54 23 L60 31 L66 23" stroke="var(--color-text)" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              {WIND[id].map((b) => {
                const r = (b.course * Math.PI) / 180
                return (
                  <g key={b.x}>
                    <path d={`M${b.x + Math.sin(r) * 18} ${b.y - Math.cos(r) * 18} l${Math.sin(r) * 26} ${-Math.cos(r) * 26}`} stroke={b.gives ? 'var(--color-accent)' : 'var(--color-ship-other)'} strokeWidth={1.6} strokeDasharray="2 4" strokeLinecap="round" />
                    <PlanShip x={b.x} y={b.y} course={b.course} hull="yacht" size={30} tone={b.gives ? 'own' : 'other'}>
                      {/* The boom swings away from the wind. */}
                      <path d={`M0 -4 Q${b.tack === 'port' ? 9 : -9} 4 ${b.tack === 'port' ? 9 : -9} 15`} fill="none" stroke="var(--color-text)" strokeWidth={2.2} strokeLinecap="round" />
                    </PlanShip>
                  </g>
                )
              })}
            </svg>
            <span>
              <span className="block text-body font-strong text-text">{t(`figure.wind.${id}`)}</span>
              <span className="block text-label text-text-muted">{t(`figure.wind.${id}Note`)}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-label text-text-muted">{t('figure.wind.legend')}</p>
    </div>
  )
}

const LADDER: readonly { id: string; type: VesselType; as?: string }[] = [
  { id: 'hampered', type: 'nuc', as: 'making' },
  { id: 'fish', type: 'fish', as: 'making' },
  { id: 'sail', type: 'sail', as: 'side' },
  { id: 'power', type: 'power', as: 'long' },
]

/** Rule 18: each vessel keeps clear of those above her. */
export function LadderFigure() {
  const { t } = useTranslation('colregs')
  return (
    <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label={t('figure.ladder.label')}>
      {LADDER.map(({ id, type, as }, i) => (
        <li key={id} className="pic-in flex items-center gap-3 rounded-inner bg-accent-muted p-2 pr-4" style={{ ...delay((LADDER.length - 1 - i) * 130), marginInlineEnd: `${(LADDER.length - 1 - i) * 7}%` }}>
          <span className="h-16 w-24 shrink-0 overflow-hidden rounded-[14px]">
            <ShipStage variant={variantOf(type, as)} aspect={48} lit={false} label="" />
          </span>
          <span>
            <span className="block text-body font-strong text-text">{t(`figure.ladder.${id}`)}</span>
            <span className="block text-label text-text-muted">{t(`figure.ladder.${id}Note`)}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

const RANGES: readonly { id: string; bars: readonly [name: string, colour: LightColour, miles: number][] }[] = [
  { id: 'from50', bars: [['masthead', 'white', 6], ['side', 'red', 3], ['other', 'white', 3]] },
  { id: 'from12', bars: [['masthead', 'white', 5], ['side', 'red', 2], ['other', 'white', 2]] },
  { id: 'under12', bars: [['masthead', 'white', 2], ['side', 'red', 1], ['other', 'white', 2]] },
]

/** Rule 22: how far each light reaches at least. */
export function RangesFigure() {
  const { t } = useTranslation('colregs')
  return (
    <div className="flex flex-col gap-4 rounded-inner bg-night px-4 py-4 text-night-ink">
      {RANGES.map((group, g) => (
        <div key={group.id}>
          <p className={cn('text-label font-strong', EVEN_FIGURES)}>
            <Figures text={t(`figure.ranges.${group.id}`)} />
          </p>
          <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">
            {group.bars.map(([name, colour, miles], i) => (
              <li key={name} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2 text-label">
                <span>{t(`figure.ranges.${name}`)}</span>
                <span className="flex items-center gap-2">
                  <span className="pic-in h-2 rounded-pill" style={{ ...delay(g * 120 + i * 60), width: `${(miles / 6) * 74}%`, background: `linear-gradient(90deg, ${LIGHT_VAR[colour]}, color-mix(in oklab, ${LIGHT_VAR[colour]} 35%, transparent))` }} />
                  <Figures text={t('unit.miles', { value: miles })} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-label">
        <Figures text={t('figure.ranges.under20')} />
      </p>
    </div>
  )
}

/** Rules 23 to 30: the vessel by night and by day, side by side. */
export function VesselFigure({ type }: { type: VesselType }) {
  const { t } = useTranslation('colregs')
  const words = useSceneWords()
  const { variants } = VESSELS[type]
  const [as, setAs] = useState(variants[0]!.id)
  const variant = variantOf(type, as)
  return (
    <div className="flex flex-col gap-3">
      {variants.length > 1 ? <PillGroup label={t('lights.variant')} options={variants.map((v) => ({ value: v.id, label: t(`vessel.${type}.as.${v.id}`) }))} value={variant.id} onChange={setAs} testId="figure-variants" /> : null}
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
        {[true, false].map((lit) => (
          <figure key={String(lit)} className="m-0">
            <div className="h-44 overflow-hidden rounded-inner">
              <ShipStage variant={variant} aspect={38} lit={lit} label={words(variant, 38, lit)} />
            </div>
            <figcaption className="mt-1.5 text-label text-text-muted">
              <span className="font-strong text-text">{t(lit ? 'figure.vessel.night' : 'figure.vessel.day')}</span> {words(variant, 38, lit)}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}

export interface SoundRow {
  key: string
  signal: Pick<SoundSignal, 'sounds' | 'gap'>
  title: string
  note: string
}

/** Rules 32, 34 and 35: signals as bars in time; a tap sounds one. */
function SoundRows({ rows }: { rows: readonly SoundRow[] }) {
  const { t } = useTranslation('colregs')
  const { id, at, playing, toggle } = useSignalPlayer()
  const span = Math.max(...rows.map((r) => signalSeconds(r.signal)), 8)
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {rows.map((row) => {
        const on = id === row.key && playing
        return (
          <li key={row.key} className="flex items-center gap-3 border-b border-divider py-2 last:border-b-0">
            <IconButton icon={on ? Pause : Play} label={t(on ? 'figure.sounds.stop' : 'figure.sounds.play', { name: row.title })} variant="tonal" onClick={() => toggle(row.key, row.signal)} data-testid={`figure-sound-${row.key}`} />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-strong text-text">{row.title}</span>
              <span className="block text-label text-text-muted">{row.note}</span>
              <SignalBars signal={row.signal} span={span} at={on ? at : undefined} height={16} className="mt-1 h-auto w-full" />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function BlastsFigure() {
  const { t } = useTranslation('colregs')
  return <SoundRows rows={(['short', 'prolonged'] as const).map((id) => ({ key: id, signal: { sounds: [id], gap: 1 }, title: t(`figure.sounds.${id}`), note: t(`figure.sounds.${id}Note`) }))} />
}

export function SignalsFigure({ ids }: { ids: readonly SignalId[] }) {
  const { t } = useTranslation('colregs')
  return <SoundRows rows={ids.map((id) => ({ key: id, signal: SIGNALS[id], title: t(`signal.${id}.name`), note: t(`signal.${id}.sounds`) }))} />
}

/** Rule 33: what a ship has on board to sound signals, by length. */
export function EquipmentFigure() {
  const { t } = useTranslation('colregs')
  const rows = [
    ['whistle', 12],
    ['bell', 24],
    ['gong', 58],
  ] as const
  return (
    <div className="rounded-inner bg-accent-muted px-4 pt-4 pb-3">
      <div className="flex flex-col gap-2">
        {rows.map(([id, from], i) => (
          <div key={id} className="relative h-11">
            <div className="pic-in absolute inset-y-0 right-0 flex items-center rounded-l-inner rounded-r-[4px] bg-accent px-3 text-body font-strong text-on-accent" style={{ ...delay(i * 140), left: `${from}%` }}>
              {t(`figure.equipment.${id}`)}
            </div>
          </div>
        ))}
      </div>
      <div className="relative mt-2 h-6 text-label text-text">
        {rows.map(([id, from]) => (
          <span key={id} className="absolute" style={{ left: `${from}%` }}>
            <Figures text={t(`figure.equipment.${id}From`)} />
          </span>
        ))}
      </div>
    </div>
  )
}

const [LOW, HIGH] = [Math.log2(60), Math.log2(800)]
const place = (hertz: number): number => ((Math.log2(hertz) - LOW) / (HIGH - LOW)) * 100

/** Annex III: the band of each whistle, deep to high, and how far it is heard. */
export function PitchFigure() {
  const { t } = useTranslation('colregs')
  const { id, playing, toggle } = useSignalPlayer()
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {WHISTLES.map((w, i) => {
        const on = id === w.id && playing
        const title = t(`sounds.whistle.${w.id}`)
        return (
          <li key={w.id} className="flex items-center gap-3 border-b border-divider py-3 last:border-b-0">
            <IconButton icon={on ? Pause : Play} label={t(on ? 'figure.sounds.stop' : 'figure.sounds.play', { name: title })} variant="tonal" onClick={() => toggle(w.id, { sounds: ['prolonged'], gap: 1 }, w.hertz)} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap justify-between gap-x-3">
                <span className={cn('text-body font-strong text-text', EVEN_FIGURES)}>
                  <Figures text={title} />
                </span>
                <span className="text-label text-text-muted">
                  <Figures text={t(`figure.pitch.${w.id}`)} />
                </span>
              </span>
              <span className="relative mt-2 block h-2.5 rounded-pill bg-accent-muted">
                <span className="pic-in absolute inset-y-0 rounded-pill bg-accent" style={{ ...delay(i * 120), left: `${place(w.band[0])}%`, right: `${100 - place(w.band[1])}%` }} />
              </span>
              <span className="mt-1 block text-label text-text-muted">
                <Figures text={t('figure.pitch.band', { from: w.band[0], to: w.band[1] })} />
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/** Rules 38 to 41: when the Rules were made and changed. */
export function DatesFigure({ current }: { current: 'force' | 'audit' }) {
  const { t } = useTranslation('colregs')
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {(['adopted', 'force', 'audit'] as const).map((id, i) => (
        <li key={id} className="pic-in relative flex gap-4 pb-5 last:pb-0" style={delay(i * 130)}>
          {i < 2 ? <span aria-hidden className="absolute top-4 bottom-0 left-[7px] w-0.5 bg-border" /> : null}
          <span aria-hidden className={cn('mt-1 size-4 shrink-0 rounded-pill border-3', id === current ? 'border-accent bg-accent' : 'border-accent bg-surface')} />
          <span>
            <span className={cn('block text-body text-text', id === current && 'font-strong')}>{t(`figure.dates.${id}`)}</span>
            <span className="block text-label text-text-muted">{t(`figure.dates.${id}Note`)}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}
