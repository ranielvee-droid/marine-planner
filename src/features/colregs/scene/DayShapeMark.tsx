import type { DayShape } from '@/domain/study'

/** One black day shape around (0, 0), about `2 r` high and wide. */
export function DayShapeMark({ shape, r }: { shape: DayShape; r: number }) {
  switch (shape) {
    case 'ball':
      return <circle r={r} />
    case 'diamond':
      return <path d={`M0 ${-r * 1.18} L${r} 0 L0 ${r * 1.18} L${-r} 0 Z`} />
    case 'cylinder':
      return <rect x={-r * 0.8} y={-r * 1.5} width={r * 1.6} height={r * 3} />
    case 'cone-up':
      return <path d={`M0 ${-r} L${r} ${r} L${-r} ${r} Z`} />
    case 'cone-down':
      return <path d={`M0 ${r} L${r} ${-r} L${-r} ${-r} Z`} />
  }
}
