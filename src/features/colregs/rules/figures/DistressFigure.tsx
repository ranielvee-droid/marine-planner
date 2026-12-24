import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { delay } from './delay'

const [RED, WHITE, INK, BLUE, ORANGE, YELLOW] = ['var(--color-light-red)', 'var(--color-light-white)', 'var(--color-ship-shape)', 'var(--color-accent)', 'var(--color-status-due-solid)', 'var(--color-light-yellow)']
const HULL = 'M14 52 H66 L60 62 H22 Z'
const line = { fill: 'none', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const star = (x: number, y: number, r: number): string => Array.from({ length: 10 }, (_, i) => `${i === 0 ? 'M' : 'L'}${(x + Math.sin((i * Math.PI) / 5) * (i % 2 ? r * 0.44 : r)).toFixed(1)} ${(y - Math.cos((i * Math.PI) / 5) * (i % 2 ? r * 0.44 : r)).toFixed(1)}`).join(' ') + 'Z'
const waves = (x: number, y: number, dir: 1 | -1, colour: string): ReactNode => [7, 13, 19].map((r) => <path key={r} d={`M${x + dir * r * 0.7} ${y - r * 0.7} A${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${x + dir * r * 0.7} ${y + r * 0.7}`} stroke={colour} {...line} />)

/** One small picture for each signal of Annex IV, drawn in an 80 × 66 box. */
const PICTURES: Record<string, { night?: boolean; draw: ReactNode }> = {
  gun: {
    draw: (
      <>
        <path d="M16 46 L46 32 L50 40 L20 54 Z" fill={INK} />
        <circle cx={24} cy={52} r={7} fill={INK} />
        <path d={star(60, 28, 11)} fill={YELLOW} stroke={ORANGE} strokeWidth={1.6} />
      </>
    ),
  },
  horn: {
    draw: (
      <>
        <path d="M14 28 H26 L46 16 V50 L26 38 H14 Z" fill={BLUE} />
        {waves(46, 33, 1, BLUE)}
      </>
    ),
  },
  stars: {
    night: true,
    draw: (
      <>
        <path d="M20 60 C26 44 34 34 46 24" stroke={WHITE} opacity={0.5} strokeDasharray="1 5" {...line} />
        <path d={star(52, 18, 9)} fill={RED} />
        <path d="M44 62 C48 52 54 46 60 44" stroke={WHITE} opacity={0.35} strokeDasharray="1 5" {...line} />
        <path d={star(66, 40, 6)} fill={RED} opacity={0.7} />
      </>
    ),
  },
  sos: {
    draw: (
      <g fill={INK}>
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={24 + i * 16} cy={18} r={3.6} />
        ))}
        {[0, 1, 2].map((i) => (
          <rect key={i} x={13 + i * 19} y={29.5} width={15} height={7} rx={3.5} />
        ))}
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={24 + i * 16} cy={48} r={3.6} />
        ))}
      </g>
    ),
  },
  mayday: {
    draw: (
      <>
        <rect x={15} y={14} width={22} height={40} rx={5} fill={INK} />
        <path d="M21 14 V5" stroke={INK} {...line} />
        <path d="M21 24 H31 M21 30 H31 M21 36 H31" stroke={WHITE} {...line} />
        {waves(38, 26, 1, BLUE)}
      </>
    ),
  },
  flags: {
    draw: (
      <>
        <path d="M22 6 V60" stroke={INK} {...line} />
        {/* N: a chequer of blue and white. C: bands of blue, white, red, white, blue. */}
        <g transform="translate(23 7)">
          <rect width={32} height={24} fill={WHITE} />
          {Array.from({ length: 16 }, (_, i) => ((i + Math.floor(i / 4)) % 2 === 0 ? <rect key={i} x={(i % 4) * 8} y={Math.floor(i / 4) * 6} width={8} height={6} fill="var(--color-ship-hull)" /> : null))}
        </g>
        <g transform="translate(23 34)">
          {['var(--color-ship-hull)', WHITE, RED, WHITE, 'var(--color-ship-hull)'].map((fill, i) => (
            <rect key={i} y={i * 4.8} width={32} height={4.8} fill={fill} />
          ))}
        </g>
      </>
    ),
  },
  square: {
    draw: (
      <>
        <path d="M30 6 V60" stroke={INK} {...line} />
        <rect x={31} y={8} width={24} height={22} fill={BLUE} />
        <circle cx={43} cy={43} r={9} fill={INK} />
      </>
    ),
  },
  flames: {
    draw: (
      <>
        <path d={HULL} fill={INK} />
        <path d="M30 52 C22 40 34 34 32 20 C42 26 42 34 46 28 C54 38 52 46 48 52 Z" fill={ORANGE} />
        <path d="M36 52 C32 46 39 41 39 34 C45 40 46 47 43 52 Z" fill={YELLOW} />
      </>
    ),
  },
  flare: {
    night: true,
    draw: (
      <>
        <path d="M22 26 A16 16 0 0 1 54 26 Z" fill={WHITE} opacity={0.85} />
        <path d="M22 26 L38 44 L54 26" stroke={WHITE} opacity={0.6} {...line} strokeWidth={1.4} />
        <circle cx={38} cy={48} r={13} fill={RED} opacity={0.3} />
        <circle cx={38} cy={48} r={5.5} fill={RED} />
      </>
    ),
  },
  smoke: {
    draw: (
      <>
        <g fill={ORANGE}>
          <circle cx={34} cy={40} r={9} />
          <circle cx={44} cy={30} r={12} opacity={0.85} />
          <circle cx={58} cy={20} r={13} opacity={0.6} />
        </g>
        <rect x={24} y={46} width={12} height={14} rx={2} fill={INK} />
      </>
    ),
  },
  arms: {
    draw: (
      <>
        <circle cx={40} cy={16} r={6.5} fill={INK} />
        <path d="M40 24 V44 M40 44 L32 60 M40 44 L48 60" stroke={INK} {...line} strokeWidth={4} />
        <path d="M40 28 L18 14 M40 28 L62 14" stroke={BLUE} {...line} strokeWidth={4} />
        <path d="M40 28 L18 44 M40 28 L62 44" stroke={BLUE} opacity={0.4} {...line} strokeWidth={4} />
      </>
    ),
  },
  dsc: {
    draw: (
      <>
        <rect x={12} y={16} width={56} height={36} rx={5} fill={INK} />
        <rect x={18} y={22} width={24} height={12} rx={2} fill="var(--color-radar-echo)" />
        <rect x={49} y={22} width={13} height={13} rx={3} fill={RED} />
        <path d="M19 43 H40" stroke={WHITE} strokeDasharray="1 5" {...line} />
      </>
    ),
  },
  satellite: {
    night: true,
    draw: (
      <>
        <g transform="translate(52 20) rotate(-32)">
          <rect x={-6} y={-7} width={12} height={14} rx={2} fill={WHITE} />
          <path d="M-22 -5 H-8 V5 H-22 Z M8 -5 H22 V5 H8 Z" fill="var(--color-radar-echo)" />
        </g>
        <path d="M22 52 L42 30" stroke={WHITE} strokeDasharray="1 5" {...line} />
        <path d="M10 58 H34 L30 64 H14 Z" fill={WHITE} />
      </>
    ),
  },
  epirb: {
    draw: (
      <>
        <path d="M30 34 H50 L47 56 H33 Z" fill={YELLOW} stroke={ORANGE} strokeWidth={1.6} />
        <path d="M32 26 H48 V34 H32 Z" fill={ORANGE} />
        <path d="M40 26 V10" stroke={INK} {...line} />
        {waves(44, 14, 1, BLUE)}
        {waves(36, 14, -1, BLUE)}
      </>
    ),
  },
  sart: {
    night: true,
    draw: (
      <>
        <circle cx={40} cy={33} r={27} fill="none" stroke="var(--color-radar-ring)" strokeWidth={1.4} />
        <path d="M40 33 L57 13" stroke="var(--color-radar-ring)" strokeWidth={1.4} />
        {Array.from({ length: 8 }, (_, i) => (
          <circle key={i} cx={43.5 + i * 2.1} cy={29 - i * 2.45} r={1.9} fill="var(--color-radar-echo)" />
        ))}
        <circle cx={40} cy={33} r={2.6} fill={WHITE} />
      </>
    ),
  },
  canvas: {
    draw: (
      <>
        <rect x={10} y={12} width={60} height={42} rx={2} fill={ORANGE} />
        <rect x={19} y={24} width={18} height={18} fill={INK} />
        <circle cx={54} cy={33} r={9.5} fill={INK} />
      </>
    ),
  },
  dye: {
    draw: (
      <>
        <path d="M4 40 Q22 28 40 36 T76 34 V62 H4 Z" fill="var(--color-sea-far)" />
        <ellipse cx={40} cy={48} rx={24} ry={9} fill="var(--color-light-green)" opacity={0.85} />
        <path d="M32 40 H48 L46 48 H34 Z" fill={ORANGE} />
      </>
    ),
  },
}

const SIGNALS = ['gun', 'horn', 'stars', 'sos', 'mayday', 'flags', 'square', 'flames', 'flare', 'smoke', 'arms', 'dsc', 'satellite', 'epirb', 'sart'] as const
const AIR = ['canvas', 'dye'] as const
const FEW = ['mayday', 'flare', 'smoke', 'epirb'] as const

function Grid({ ids }: { ids: readonly string[] }) {
  const { t } = useTranslation('colregs')
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-4 p-0 @md:grid-cols-3 @2xl:grid-cols-4">
      {ids.map((id, i) => {
        const { night, draw } = PICTURES[id]!
        return (
          <li key={id} className="pic-in" style={delay(Math.min(i, 8) * 40)}>
            <svg aria-hidden viewBox="0 0 80 66" className={`block h-24 w-full rounded-inner ${night ? 'bg-night' : 'bg-accent-muted'}`}>
              {draw}
            </svg>
            <p className="mt-1.5 text-label text-text">{t(`figure.distress.${id}`)}</p>
          </li>
        )
      })}
    </ul>
  )
}

/** Rule 37 and Annex IV: the distress signals in pictures. */
export function DistressFigure({ few = false }: { few?: boolean }) {
  const { t } = useTranslation('colregs')
  if (few) return <Grid ids={FEW} />
  return (
    <div className="flex flex-col gap-5">
      <Grid ids={SIGNALS} />
      <div className="flex flex-col gap-3">
        <p className="text-body font-strong text-text">{t('figure.distress.air')}</p>
        <Grid ids={AIR} />
      </div>
    </div>
  )
}
