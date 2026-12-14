import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'

/**
 * Small plotting diagrams, drawn in a local plane in nautical miles (east, north) like a plotting sheet.
 * Strokes and text use colour tokens only (`stroke-text`, `fill-accent-text`…), so Night draws them in red
 * and nothing else (DESIGN.md Night rule 3: series told apart by dash pattern and label, never by hue).
 * Flat content: no surface, no shadow, a hairline frame.
 */

const SIZE = 320
const HALF = SIZE / 2
const D2R = Math.PI / 180

/** A round scale-bar length near a quarter of the plot. */
function niceScale(rangeNm: number): number {
  const target = rangeNm / 2
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200]
  let best = steps[0] ?? 1
  for (const s of steps) if (s <= target) best = s
  return best
}

/** A label's top-left kept inside the frame: `chars` wide at about 7.8 px a character (a safe width at 12 px). */
function clampLabel(x: number, y: number, chars: number): { x: number; y: number } {
  const w = chars * 7.8
  return { x: Math.min(SIZE - 10 - w, Math.max(10, x)), y: Math.min(SIZE - 34, Math.max(64, y)) }
}

function fmtNm(nm: number): string {
  return nm < 1 ? nm.toFixed(1) : String(nm)
}

function Frame({ label, children, testId, className }: { label: string; children: React.ReactNode; testId: string; className?: string }) {
  const id = useId()
  return (
    <figure className={cn('m-0 flex min-w-0 flex-col gap-2', className)} data-testid={testId}>
      <svg
        role="img"
        aria-labelledby={`${id}-cap`}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="aspect-square w-full rounded-card border border-border font-ui"
      >
        <defs>
          <clipPath id={`${id}-clip`}>
            <rect x="1" y="1" width={SIZE - 2} height={SIZE - 2} rx="11" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id}-clip)`}>{children}</g>
      </svg>
      <figcaption id={`${id}-cap`} className="text-label text-text-muted">
        {label}
      </figcaption>
    </figure>
  )
}

function NorthMark() {
  return (
    <g aria-hidden className="stroke-text-muted fill-text-muted">
      <line x1={SIZE - 24} y1={46} x2={SIZE - 24} y2={18} strokeWidth={2} strokeLinecap="round" />
      <path d={`M ${SIZE - 24} 12 l -5 9 h 10 z`} stroke="none" />
      <text x={SIZE - 24} y={62} textAnchor="middle" fontSize={12} stroke="none" fontWeight={600}>
        N
      </text>
    </g>
  )
}

function ScaleBar({ nm, pxPerNm }: { nm: number; pxPerNm: number }) {
  const len = nm * pxPerNm
  const x = 16
  const y = SIZE - 18
  return (
    <g aria-hidden className="stroke-text-muted fill-text-muted">
      <line x1={x} y1={y} x2={x + len} y2={y} strokeWidth={2} />
      <line x1={x} y1={y - 5} x2={x} y2={y + 1} strokeWidth={2} />
      <line x1={x + len} y1={y - 5} x2={x + len} y2={y + 1} strokeWidth={2} />
      <text x={x} y={y - 9} fontSize={11} stroke="none" className="font-numeral">
        {fmtNm(nm)} nm
      </text>
    </g>
  )
}

export interface LopPlotProps {
  zn: number
  interceptNm: number
  /** "081.9°" and "4.1 nm": figures already formatted by the core (set in the numeral face). */
  znFigure: string
  interceptFigure: string
  /** "Toward" or "Away" (the UI face). */
  direction: string
}

/** DR in the centre, the azimuth line, the intercept toward or away, and the position line through its end. */
export function LopPlot({ zn, interceptNm, znFigure, interceptFigure, direction }: LopPlotProps) {
  const { t, i18n } = useTranslation('navigation')
  const range = Math.max(Math.abs(interceptNm) * 1.7, 4)
  const s = HALF / range
  const sx = Math.sin(zn * D2R)
  const cy = Math.cos(zn * D2R)
  const px = (e: number) => HALF + e * s
  const py = (n: number) => HALF - n * s
  const ip = { e: sx * interceptNm, n: cy * interceptNm }
  const far = range * 2
  const lopDir = { e: Math.cos(zn * D2R), n: -Math.sin(zn * D2R) }
  // The LOP label sits along the line, a little to the far side of it from the DR, inside the frame.
  const away = interceptNm >= 0 ? 1 : -1
  const lopLabel = clampLabel(px(ip.e + lopDir.e * range * 0.55) + sx * away * 16, py(ip.n + lopDir.n * range * 0.55) - cy * away * 16, 3)
  // The DR label on the side away from the intercept.
  const drLabel = clampLabel(px(0) - sx * 18 - 10, py(0) + cy * 18 + 4, 2)
  return (
    <Frame label={t('plot.lopCaption', { zn: `Zn ${znFigure}`, intercept: `${interceptFigure} ${direction.toLocaleLowerCase(i18n.language || 'en')}` })} testId="nav-lop-plot">
      <NorthMark />
      {/* Azimuth line through the DR (dashed), both ways. */}
      <line x1={px(-sx * far)} y1={py(-cy * far)} x2={px(sx * far)} y2={py(cy * far)} className="stroke-text-muted" strokeWidth={1.5} strokeDasharray="6 5" />
      {/* Position line at right angles to Zn through the intercept point. */}
      <line
        x1={px(ip.e - lopDir.e * far)}
        y1={py(ip.n - lopDir.n * far)}
        x2={px(ip.e + lopDir.e * far)}
        y2={py(ip.n + lopDir.n * far)}
        className="stroke-text"
        strokeWidth={2.5}
        data-testid="nav-lop-line"
      />
      {/* The intercept: DR to the intercept point. */}
      <line x1={px(0)} y1={py(0)} x2={px(ip.e)} y2={py(ip.n)} className="stroke-accent-text" strokeWidth={4} strokeLinecap="round" />
      <circle cx={px(ip.e)} cy={py(ip.n)} r={5} className="fill-accent-text" />
      <circle cx={px(0)} cy={py(0)} r={6} className="fill-surface stroke-text" strokeWidth={2} />
      <g className="fill-text stroke-bg" fontSize={12} fontWeight={600} strokeWidth={5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
        <text x={drLabel.x} y={drLabel.y}>
          DR
        </text>
        <text x={lopLabel.x} y={lopLabel.y}>
          LOP
        </text>
      </g>
      {/* Legend, top left: the azimuth and the intercept, so no label sits on a line. */}
      <g className="fill-text" fontSize={12} fontWeight={600}>
        <text x={14} y={24}>
          Zn{'\u00A0'}
          <tspan className="font-numeral">{znFigure}</tspan>
        </text>
        <text x={14} y={42} className="fill-accent-text">
          <tspan className="font-numeral">{interceptFigure}</tspan>
          {'\u00A0'}
          {direction}
        </text>
      </g>
      <ScaleBar nm={niceScale(range)} pxPerNm={s} />
    </Frame>
  )
}

export interface FixPlotLine {
  /** East and north of the fix, nautical miles. */
  e: number
  n: number
  zn: number
  /** The line's number ("1"), in the numeral face, and its body ("Capella"), in the UI face. */
  number: string
  label: string
}

export interface FixPlotProps {
  lines: readonly FixPlotLine[]
  /** 1σ ellipse: semi-axes in nm, major axis bearing. */
  ellipse: { a: number; b: number; orientationDeg: number }
  /** The DR (east, north of the fix), if it is to be shown. */
  dr?: { e: number; n: number } | null
  caption: string
}

const DASHES = ['', '8 5', '2 5', '12 4 2 4', '4 4']

/** The position lines (told apart by dash pattern and label), the fix, its 1-sigma error ellipse and the DR. */
export function FixPlot({ lines, ellipse, dr, caption }: FixPlotProps) {
  const reach = Math.max(1, ellipse.a * 2.5, ...lines.map((l) => Math.hypot(l.e, l.n) * 1.2), dr ? Math.hypot(dr.e, dr.n) * 1.15 : 0)
  const range = Math.min(reach * 1.25, 200)
  const s = HALF / range
  const px = (e: number) => HALF + e * s
  const py = (n: number) => HALF - n * s
  const far = range * 3
  // Labels where each line meets a box a little inside the frame, at whichever end is farthest from the
  // labels already placed, so near-parallel lines never stack their names.
  const box = range * 0.72
  const placed: { x: number; y: number }[] = [{ x: HALF, y: HALF }]
  const labels = lines.map((line) => {
    const l = { ...line, label: `${line.number} ${line.label}`.trim() }
    const d = { e: Math.cos(l.zn * D2R), n: -Math.sin(l.zn * D2R) }
    const ends = [1, -1].map((sign) => {
      const te = Math.abs(d.e) > 1e-9 ? (sign * Math.sign(d.e) * box - l.e) / (sign * d.e) : Infinity
      const tn = Math.abs(d.n) > 1e-9 ? (sign * Math.sign(d.n) * box - l.n) / (sign * d.n) : Infinity
      const t = Math.max(0, Math.min(te > 0 ? te : Infinity, tn > 0 ? tn : Infinity))
      const tt = Number.isFinite(t) ? t : 0
      return { x: px(l.e + sign * d.e * tt), y: py(l.n + sign * d.n * tt) }
    })
    const score = (p: { x: number; y: number }) => Math.min(...placed.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))
    const best = (ends[0] && ends[1] && score(ends[1]) > score(ends[0]) ? ends[1] : ends[0]) ?? { x: HALF, y: HALF }
    const at = clampLabel(best.x - (l.label.length * 7.2) / 2, best.y - 8, l.label.length * 0.95)
    placed.push({ x: at.x + (l.label.length * 7.2) / 2, y: at.y })
    return { d, at }
  })
  return (
    <Frame label={caption} testId="nav-fix-plot">
      <NorthMark />
      {lines.map((l, i) => {
        const { d, at } = labels[i] ?? { d: { e: 1, n: 0 }, at: { x: 10, y: 64 } }
        return (
          <g key={`${l.number}-${l.label}`} data-testid="nav-fix-line">
            <line x1={px(l.e - d.e * far)} y1={py(l.n - d.n * far)} x2={px(l.e + d.e * far)} y2={py(l.n + d.n * far)} className="stroke-text" strokeWidth={2} strokeDasharray={DASHES[i % DASHES.length]} />
            <text x={at.x} y={at.y} className="fill-text stroke-bg" fontSize={11} fontWeight={600} strokeWidth={5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
              <tspan className="font-numeral">{l.number}</tspan>
              {l.label ? `\u00A0${l.label}` : null}
            </text>
          </g>
        )
      })}
      <ellipse
        cx={px(0)}
        cy={py(0)}
        rx={Math.max(1.5, ellipse.a * s)}
        ry={Math.max(1.5, ellipse.b * s)}
        transform={`rotate(${ellipse.orientationDeg - 90} ${px(0)} ${py(0)})`}
        className="fill-none stroke-accent-text"
        strokeWidth={2}
        data-testid="nav-fix-ellipse"
      />
      <g className="stroke-accent-text" strokeWidth={3} strokeLinecap="round">
        <line x1={px(0) - 8} y1={py(0)} x2={px(0) + 8} y2={py(0)} />
        <line x1={px(0)} y1={py(0) - 8} x2={px(0)} y2={py(0) + 8} />
      </g>
      {dr ? (
        <g>
          <circle cx={px(dr.e)} cy={py(dr.n)} r={5} className="fill-surface stroke-text-muted" strokeWidth={2} />
          <text x={px(dr.e) + 9} y={py(dr.n) + 4} className="fill-text-muted stroke-bg" fontSize={11} fontWeight={600} strokeWidth={5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
            DR
          </text>
        </g>
      ) : null}
      <ScaleBar nm={niceScale(range)} pxPerNm={s} />
    </Frame>
  )
}
