import { arc, line, polar } from './geometry'

const R = 138

/** The meridian seen from the west: north to the left, south to the right, the observer in the middle. */
export function MeridianSection({ lat, dec, words }: { lat: number; dec: number; words: { label: string; zenith: string; sun: string; equator: string; n: string; s: string; lat: string; dec: string; z: string } }) {
  const sun = lat - dec
  const equator = lat
  const mark = (deg: number, r: number) => {
    const [px, py] = polar(deg, r)
    return { x: px, y: py }
  }
  /** A label in the middle of an arc; too narrow an arc has its label left out (the working names it). */
  const arcLabel = (from: number, to: number, r: number, text: string) => {
    if (Math.abs(to - from) < 7) return null
    const p = mark((from + to) / 2, r)
    return (
      <text {...p} textAnchor="middle" dominantBaseline="middle" fontSize={13} className="fill-text font-strong">
        {text}
      </text>
    )
  }
  const near = Math.abs(sun - equator) < 9 || Math.abs(equator) < 9
  const s = mark(sun, R)
  return (
    <svg viewBox="-180 -178 360 206" role="img" aria-label={words.label} className="block w-full font-ui" data-testid="meridian-section">
      <path d={`M${-R} 0A${R} ${R} 0 0 1 ${R} 0Z`} className="fill-sky-low" />
      <path d={arc(-90, 90, R)} className="fill-none stroke-chart-line" strokeWidth={2} />
      <rect x={-172} y={0} width={344} height={8} rx={4} className="fill-sea-near" />
      <line x1={0} y1={0} x2={0} y2={-R} className="stroke-text-muted" strokeWidth={1.5} strokeDasharray="4 4" />
      <line x1={0} y1={0} x2={mark(equator, R).x} y2={mark(equator, R).y} className="stroke-text-muted" strokeWidth={1.5} strokeDasharray="4 4" />
      <line x1={0} y1={0} x2={s.x} y2={s.y} className="stroke-accent" strokeWidth={2.5} />
      <path d={arc(0, equator, 58)} className="fill-none stroke-text" strokeWidth={2} />
      <path d={arc(0, sun, 88)} className="fill-none stroke-accent" strokeWidth={3} />
      <path d={arc(sun, equator, 112)} className="fill-none stroke-status-info-solid" strokeWidth={3} />
      {/* The Sun's line may cut the angle: the label goes in the wider part. */}
      {sun / equator > 0 && sun / equator < 1 ? arcLabel(sun / equator < 0.5 ? sun : 0, sun / equator < 0.5 ? equator : sun, 44, words.lat) : arcLabel(0, equator, 44, words.lat)}
      {arcLabel(0, sun, 76, words.z)}
      {arcLabel(sun, equator, 126, words.dec)}
      <circle cx={s.x} cy={s.y} r={11} className="fill-light-yellow stroke-text" strokeWidth={1.5} />
      <text x={0} y={-R - 10} textAnchor="middle" fontSize={12} className="fill-text-muted">
        {words.zenith}
      </text>
      {near ? null : (
        <text x={mark(equator, R + 8).x} y={mark(equator, R + 8).y} textAnchor={equator > 0 ? 'start' : 'end'} fontSize={12} className="fill-text-muted">
          {words.equator}
        </text>
      )}
      <circle r={4} className="fill-text" />
      <text x={-170} y={-8} fontSize={13} className="fill-text font-strong">
        {words.n}
      </text>
      <text x={170} y={-8} textAnchor="end" fontSize={13} className="fill-text font-strong">
        {words.s}
      </text>
    </svg>
  )
}

/** The Sun's height through the sextant in the half hours round noon: the climb, the hang and the dip. */
export function NoonCurve({ curve, at, label }: { curve: readonly { minutes: number; alt: number }[]; at: number; label: string }) {
  const [w, h, pad] = [360, 150, 24]
  const alts = curve.map((c) => c.alt)
  const [lo, hi] = [Math.min(...alts), Math.max(...alts)]
  const x = (m: number): number => pad + ((m - curve[0]!.minutes) / (curve[curve.length - 1]!.minutes - curve[0]!.minutes)) * (w - 2 * pad)
  const y = (a: number): number => 24 + ((hi - a) / (hi - lo || 1)) * (h - 62)
  const i = Math.min(curve.length - 2, Math.max(0, Math.floor(((at - curve[0]!.minutes) / (curve[curve.length - 1]!.minutes - curve[0]!.minutes)) * (curve.length - 1))))
  const [a, b] = [curve[i]!, curve[i + 1]!]
  const alt = a.alt + ((b.alt - a.alt) * (at - a.minutes)) / (b.minutes - a.minutes)
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="block w-full font-ui" data-testid="noon-curve">
      <rect width={w} height={h - 22} rx={12} className="fill-sky-low" />
      <line x1={x(0)} x2={x(0)} y1={8} y2={h - 26} className="stroke-text-muted" strokeWidth={1.5} strokeDasharray="4 4" />
      <path d={line(curve.map((c) => [x(c.minutes), y(c.alt)] as const))} className="fill-none stroke-accent" strokeWidth={2.5} />
      <circle cx={x(at)} cy={y(alt)} r={11} className="fill-light-yellow stroke-text" strokeWidth={1.5} />
      {[-30, 0, 30].map((m) => (
        <text key={m} x={x(m)} y={h - 5} textAnchor="middle" fontSize={12} className="fill-text-muted font-numeral">
          {m > 0 ? `+${m}` : m === 0 ? '0' : `−${-m}`} min
        </text>
      ))}
    </svg>
  )
}
