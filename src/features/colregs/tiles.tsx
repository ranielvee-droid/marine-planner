import { SIGNALS } from '@/domain/colregs/signals'
import { variantOf } from '@/domain/colregs/vessels'

import { Head, Line, PlanShip } from './rules/figures/Pic'
import { polar, wedge } from './scene/polar'
import { ShipStage } from './scene/ShipStage'
import { SignalBars } from './scene/SignalBars'
import { SoundStage } from './scene/SoundStage'

const SLICE = { viewBox: '0 0 240 160', preserveAspectRatio: 'xMidYMid slice', className: 'block size-full' } as const

/** Crossing: the own ship turns to starboard and passes astern of the other. The tracks draw themselves once. */
export function EncounterTile() {
  return (
    <svg {...SLICE} className="block size-full bg-chart-sea">
      <g stroke="var(--color-chart-grid)" strokeWidth={1}>
        {[24, 72, 120, 168, 216].map((x) => (
          <line key={x} x1={x} x2={x} y1={0} y2={160} />
        ))}
        {[32, 80, 128].map((y) => (
          <line key={y} x1={0} x2={240} y1={y} y2={y} />
        ))}
      </g>
      <path d="M92 150 V20" fill="none" stroke="var(--color-text-faint)" strokeWidth={1.5} strokeDasharray="3 5" />
      <Line stroke="var(--color-ship-other)" d="M218 52 H84" />
      <Line d="M92 142 V122 C92 104 112 98 126 90 C146 78 152 62 152 34" wait={160} />
      <Head x={152} y={26} course={0} wait={620} />
      <PlanShip x={70} y={52} course={270} tone="other" size={40} />
      <PlanShip x={123} y={92} course={52} size={40} />
    </svg>
  )
}

export function LightsTile() {
  return <ShipStage variant={variantOf('trawl', 'making')} aspect={52} lit outline label="" className="size-full" />
}

/** Rule 19: the part of the sea in which the contact lies, and the turn that is left. */
export function FogTile() {
  const [x, y] = polar(-38, 54).split(' ').map(Number) as [number, number]
  return (
    <svg {...SLICE} viewBox="-120 -80 240 160" className="block size-full bg-night">
      <path d={wedge([-90, 90], 72)} fill="var(--color-radar-echo)" opacity={0.16} />
      <g fill="none" stroke="var(--color-radar-ring)" strokeWidth={1.2}>
        {[24, 48, 72].map((r) => (
          <circle key={r} r={r} />
        ))}
      </g>
      <path d="M-72 0 H72" stroke="var(--color-radar-echo)" strokeWidth={1} strokeDasharray="4 5" opacity={0.8} />
      <path d={`M${x} ${y} L0 0`} stroke="var(--color-radar-echo)" strokeWidth={1.6} strokeDasharray="2 5" />
      <ellipse cx={x} cy={y} rx={8} ry={4.4} transform={`rotate(-38 ${x} ${y})`} fill="var(--color-radar-echo)" />
      <Line stroke="var(--color-light-green)" strokeWidth={3} d="M0 -18 C0 -34 8 -42 24 -42" />
      <PlanShip x={0} y={0} course={0} size={26} />
    </svg>
  )
}

export function SoundsTile() {
  return (
    <div className="relative size-full">
      <SoundStage id="overtakeStarboard" at={1.5} playing={false} label="" className="size-full" />
      <SignalBars signal={SIGNALS.overtakeStarboard} centred className="absolute bottom-3 left-[12%] h-3 w-[76%]" />
    </div>
  )
}
