import { useId } from 'react'

import { type SignalId, SIGNALS, timeline } from '@/domain/colregs/signals'
import { HULLS, type ShipPoint, type VesselType, type VesselVariant, variantOf } from '@/domain/colregs/vessels'

import { lengthOf, toScreen, topOf } from './hulls'
import { ShipStage } from './ShipStage'

/** The ship that gives each signal, the side she is seen from, and how far she turns with it. */
const SHIPS: Record<SignalId, { type: VesselType; as?: string; aspect: number; turn?: number }> = {
  toStarboard: { type: 'power', as: 'long', aspect: 180, turn: -42 },
  toPort: { type: 'power', as: 'long', aspect: 180, turn: 42 },
  astern: { type: 'power', as: 'long', aspect: 118 },
  doubt: { type: 'power', as: 'long', aspect: 28 },
  overtakeStarboard: { type: 'power', as: 'long', aspect: 168 },
  overtakePort: { type: 'power', as: 'long', aspect: -168 },
  overtakeAgree: { type: 'power', as: 'under50', aspect: 26 },
  bend: { type: 'power', as: 'under50', aspect: -40 },
  making: { type: 'power', as: 'long', aspect: 52 },
  stopped: { type: 'power', as: 'long', aspect: 70 },
  hampered: { type: 'ram', as: 'making', aspect: 58 },
  towed: { type: 'power', as: 'under50', aspect: 62 },
  pilotId: { type: 'pilot', as: 'making', aspect: 48 },
  anchorBell: { type: 'anchor', as: 'under50', aspect: 60 },
  anchorGong: { type: 'anchor', as: 'from100', aspect: 74 },
  anchorWarning: { type: 'anchor', as: 'from50', aspect: 34 },
  agroundBell: { type: 'aground', as: 'from50', aspect: 58 },
}

const shipOf = (id: SignalId): VesselVariant => {
  const { type, as } = SHIPS[id]
  const ship = variantOf(type, as)
  // Stopped: the same ship without her wake.
  return id === 'stopped' ? { ...ship, way: false } : ship
}

const ease = (part: number): number => (part < 0.5 ? 2 * part * part : 1 - (2 - 2 * part) ** 2 / 2)

export interface SoundStageProps {
  id: SignalId
  /** Seconds into the signal. */
  at: number
  playing: boolean
  label: string
  className?: string
}

/** The ship that sounds the signal: rings run out from her whistle, her bell or her gong, and she does what it says. */
export function SoundStage({ id, at, playing, label, className }: SoundStageProps) {
  const fogId = useId()
  const ship = shipOf(id)
  const { aspect, turn = 0 } = SHIPS[id]
  const signal = SIGNALS[id]
  const hull = HULLS[ship.hull]
  // She starts to turn when the first blast is out.
  const turned = aspect + turn * ease(Math.max(0, Math.min(1, (at - 0.8) / 2.6)))
  const mast = hull.aft ?? hull.fore
  const from: Record<'whistle' | 'bell' | 'gong', ShipPoint> = {
    whistle: { f: mast.f, s: 0, u: mast.u * 0.82 },
    bell: { f: hull.length * 0.42, s: 0, u: hull.deck + 3 },
    gong: { f: -hull.length * 0.44, s: 0, u: hull.deck + 3 },
  }
  const reach = topOf(ship.hull) * 0.62
  const width = Math.max(lengthOf(ship.hull) * 1.16, topOf(ship.hull) * 2.1)
  const rings = timeline(signal).flatMap((s, i) => {
    const place = toScreen(from[s.kind === 'gong' ? 'gong' : s.kind === 'bell' || s.kind === 'stroke' ? 'bell' : 'whistle'], turned)
    const every = 0.42
    const count = Math.max(1, Math.floor(s.seconds / every))
    return Array.from({ length: count }, (_, n) => ({ key: `${i} ${n}`, ...place, age: (at - s.start - n * every) / 1.3 })).filter((r) => r.age > 0 && r.age < 1)
  })
  const fog = signal.group === 'fog' || signal.group === 'anchor'
  return (
    <ShipStage variant={ship} aspect={turned} lit={false} label={label} className={className}>
      {fog ? (
        <>
          <defs>
            <linearGradient id={fogId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--color-surface)" stopOpacity={0.55} />
              <stop offset="0.6" stopColor="var(--color-surface)" stopOpacity={0.72} />
              <stop offset="1" stopColor="var(--color-surface)" stopOpacity={0.4} />
            </linearGradient>
          </defs>
          <rect x={-width * 6} width={width * 12} y={-width * 1.2} height={width * 2.4} fill={`url(#${fogId})`} />
        </>
      ) : null}
      {at > 0 && (playing || rings.length > 0)
        ? rings.map((r) => <circle key={r.key} cx={r.x} cy={r.y} r={reach * (0.12 + r.age * 0.88)} fill="none" stroke="var(--color-accent)" strokeWidth={width * 0.006} opacity={(1 - r.age) * 0.75} />)
        : null}
    </ShipStage>
  )
}
