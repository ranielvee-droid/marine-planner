import { cn } from '@/design/cn'
import type { UkcResult } from '@/lib/bridge/squat'

const [SURFACE, BED] = [86, 206]

/** The ship over the seabed from her port side, bow to the left. Depths are to one scale; the ship's length is not. */
export function SquatPicture({ result, draught, minimum, words }: { result: UkcResult; draught: number; minimum: number | null; words: { label: string; ukc: string; minimum: string; bow: string } }) {
  // Deep water: the seabed stays in the frame, so the scale follows the depth, down to a third.
  const scale = Math.min((BED - SURFACE) / result.waterDepth, 42 / Math.max(draught * 0.25, 0.01))
  const bed = SURFACE + result.waterDepth * scale
  const keel = SURFACE + draught * scale
  const sink = Math.min(result.squat * scale, bed - keel)
  // The end that squats most goes down by the squat, the other by half of it.
  const [bow, stern] = result.end === 'bow' ? [1, 0.5] : result.end === 'stern' ? [0.5, 1] : [1, 1]
  const angle = (Math.atan2((stern - bow) * sink, 250) * 180) / Math.PI
  const lowest = keel + sink
  const tone = result.verdict === 'aground' || result.verdict === 'below' ? 'stroke-status-overdue-solid' : 'stroke-text'
  const markX = result.end === 'stern' ? 292 : 68
  const min = minimum ? bed - minimum * scale : null
  return (
    <svg viewBox="0 0 360 236" role="img" aria-label={words.label} className="block w-full font-ui" data-testid="squat-picture">
      <rect width={360} height={236} rx={14} className="fill-sky-low" />
      <path d={`M0 ${SURFACE}H360V${bed}H0Z`} className="fill-chart-shoal" />
      <g className="transition-transform duration-(--duration-3) ease-out motion-reduce:transition-none" style={{ transform: `translateY(${(((bow + stern) / 2) * sink).toFixed(2)}px) rotate(${angle.toFixed(3)}deg)`, transformOrigin: `180px ${SURFACE}px` }}>
        <path d={`M44 ${SURFACE - 24}H316L310 ${keel - 8}Q308 ${keel} 298 ${keel}H74Q58 ${keel} 60 ${(SURFACE + keel) / 2}Z`} className="fill-ship-hull" />
        <path d={`M53 ${SURFACE + 2}H313.5L310 ${keel - 8}Q308 ${keel} 298 ${keel}H74Q58 ${keel} 60 ${(SURFACE + keel) / 2}Z`} className="fill-ship-boot" />
        <path d={`M264 ${SURFACE - 24}V${SURFACE - 60}H300V${SURFACE - 24}Z`} className="fill-ship-house" />
        <rect x={258} y={SURFACE - 66} width={44} height={11} rx={2} className="fill-ship-house" />
        <rect x={261} y={SURFACE - 63} width={38} height={4.5} className="fill-ship-glass" />
        <rect x={303} y={SURFACE - 52} width={9} height={28} className="fill-ship-funnel" />
        {[86, 122, 158, 194, 230].map((x) => (
          <rect key={x} x={x} y={SURFACE - 30} width={28} height={6} rx={1.5} className="fill-ship-deck" />
        ))}
      </g>
      <line x1={0} x2={360} y1={SURFACE} y2={SURFACE} className="stroke-sea-near" strokeWidth={2} />
      <path d={`M0 ${bed}Q60 ${bed - 3} 120 ${bed}T240 ${bed}T360 ${bed}V222a14 14 0 0 1-14 14H14a14 14 0 0 1-14-14Z`} className="fill-chart-land" />
      {min !== null && min > SURFACE ? (
        <>
          <line x1={0} x2={360} y1={min} y2={min} className="stroke-status-due-solid" strokeWidth={2} strokeDasharray="6 4" />
          <text x={354} y={bed + 17} textAnchor="end" fontSize={12} className="fill-text">
            {words.minimum}
          </text>
        </>
      ) : null}
      {bed - lowest > 3 ? <path d={`M${markX} ${lowest.toFixed(1)}V${bed}M${markX - 6} ${lowest.toFixed(1)}h12M${markX - 6} ${bed}h12`} className={cn('fill-none', tone)} strokeWidth={2.5} /> : null}
      <text x={6} y={bed + 17} fontSize={13} className="fill-text font-strong">
        {words.ukc}
      </text>
      <text x={8} y={SURFACE - 30} fontSize={12} className="fill-text-muted">
        {words.bow}
      </text>
    </svg>
  )
}
