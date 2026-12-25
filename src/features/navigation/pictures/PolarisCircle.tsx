import { polar } from './geometry'

/** Looking north: Polaris goes round the pole once in a sidereal day, against the clock. */
export function PolarisCircle({ lha, words }: { lha: number; words: { label: string; pole: string; star: string; west: string; east: string; horizon: string; difference: string } }) {
  const r = 82
  // West is on the left when facing north, and the hour angle grows westward.
  const [x, y] = polar(-lha, r)
  const right = x < 0
  return (
    <svg viewBox="-180 -128 360 262" role="img" aria-label={words.label} className="block w-full font-ui" data-testid="polaris-circle">
      <rect x={-180} y={-128} width={360} height={262} rx={14} className="fill-night" />
      <path d="M-180 104H180V120a14 14 0 0 1-14 14H-166a14 14 0 0 1-14-14Z" className="fill-night-sea" />
      <line x1={-180} x2={180} y1={104} y2={104} className="stroke-night-ink" strokeWidth={1.5} />
      <circle r={r} className="fill-none stroke-radar-ring" strokeWidth={2} />
      <line x1={-150} x2={150} y1={0} y2={0} className="stroke-night-ink" strokeWidth={1} strokeDasharray="4 4" opacity={0.6} />
      <line x1={0} x2={0} y1={-108} y2={104} className="stroke-night-ink" strokeWidth={1} strokeDasharray="4 4" opacity={0.6} />
      <line x1={0} y1={0} x2={x} y2={y} className="stroke-radar-ring" strokeWidth={1.5} />
      {Math.abs(y) > 4 ? <line x1={x} x2={x} y1={0} y2={y} className="stroke-radar-echo" strokeWidth={3} /> : null}
      <text x={right ? 8 : -8} y={y < 0 ? 18 : -10} textAnchor={right ? 'start' : 'end'} fontSize={12} className="fill-night-ink">
        {words.pole}
      </text>
      <circle r={3.5} className="fill-night-ink" />
      <circle cx={x} cy={y} r={7} className="fill-light-white" />
      <text x={x + (right ? -13 : 13)} y={y + 4} textAnchor={right ? 'end' : 'start'} fontSize={13} className="fill-light-white font-strong">
        {words.star}
      </text>
      <text x={x + (right ? -9 : 9)} y={y + (y < 0 ? 20 : -14)} textAnchor={right ? 'end' : 'start'} fontSize={12} className="fill-radar-echo font-numeral">
        {words.difference}
      </text>
      <text x={-168} y={96} fontSize={12} className="fill-night-ink">
        {words.west}
      </text>
      <text x={168} y={96} textAnchor="end" fontSize={12} className="fill-night-ink">
        {words.east}
      </text>
      <text x={0} y={124} textAnchor="middle" fontSize={12} className="fill-night-ink">
        {words.horizon}
      </text>
    </svg>
  )
}
