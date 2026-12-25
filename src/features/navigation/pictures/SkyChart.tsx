import type { PointerEvent } from 'react'

import type { SkyBody } from '@/lib/astro'

import { polar } from './geometry'

const EDGE = 150
const place = (b: Pick<SkyBody, 'azimuth' | 'altitude'>): [number, number] => polar(b.azimuth, ((90 - b.altitude) / 90) * EDGE)
const size = (mag: number | undefined): number => Math.max(2, 5.4 - (mag ?? 1) * 1.1)

/**
 * The whole sky as a compass card: the zenith in the middle, the horizon on the rim, true bearings round it. The band
 * good for sights is lit; the three best bodies are joined to the ship. Tapping picks the nearest body.
 */
export function SkyChart({ sky, best, picked, onPick, names, words }: { sky: readonly SkyBody[]; best: readonly SkyBody[]; picked: string | null; onPick: (body: string) => void; names: (b: SkyBody) => string; words: { label: string; n: string; e: string; s: string; w: string } }) {
  const chosen = new Set(best.map((b) => b.body))
  const ring = (alt: number): number => ((90 - alt) / 90) * EDGE
  // Names for the three, the picked one and the brightest, where they do not run into each other.
  const taken: { x: number; y: number; w: number }[] = []
  const labels = [...sky]
    .sort((a, b) => Number(b.body === picked) - Number(a.body === picked) || Number(chosen.has(b.body)) - Number(chosen.has(a.body)) || Number(b.body === 'sun') - Number(a.body === 'sun') || (a.mag ?? -5) - (b.mag ?? -5))
    .flatMap((b) => {
      const must = b.body === picked || chosen.has(b.body) || b.body === 'sun' || b.body === 'moon'
      if (!must && (b.mag ?? -5) > 1.7) return []
      const [px, py] = place(b)
      const text = names(b)
      const w = text.length * 6.8
      // Of the four places round the star, the one that covers the fewest stars and names and stays on the card.
      const cost = (o: { x: number; y: number }): number => {
        const box = [o.x - 2, o.x + w + 2, o.y - 12, o.y + 4] as const
        const off = [box[0], box[1]].some((bx) => Math.max(Math.hypot(bx, box[2]), Math.hypot(bx, box[3])) > EDGE + 22)
        const names = taken.filter((n) => n.x < box[1] && n.x + n.w > box[0] && Math.abs(n.y - o.y) < 14).length
        const stars = sky.filter((other) => {
          const [ox, oy] = place(other)
          return other.body !== b.body && ox > box[0] - 3 && ox < box[1] + 3 && oy > box[2] - 3 && oy < box[3] + 3
        }).length
        return (off ? 100 : 0) + names * 10 + stars
      }
      const gap = must ? 14 : 9
      const spots = [{ x: px + gap, y: py + 4 }, { x: px - gap - w, y: py + 4 }, { x: px - w / 2, y: py - gap - 1 }, { x: px - w / 2, y: py + gap + 11 }]
      const spot = spots.map((o) => ({ ...o, cost: cost(o) })).reduce((m, o) => (o.cost < m.cost ? o : m))
      if (!must && spot.cost > 0) return []
      const at = { x: spot.x, y: spot.y, w }
      taken.push(at)
      return [{ body: b.body, text, x: at.x, y: at.y, must }]
    })
  const pick = (e: PointerEvent<SVGSVGElement>): void => {
    const box = e.currentTarget.getBoundingClientRect()
    const k = 356 / box.width
    const [tx, ty] = [(e.clientX - box.left) * k - 178, (e.clientY - box.top) * k - 178]
    let found: { body: string; d: number } | null = null
    for (const b of sky) {
      const [px, py] = place(b)
      const d = Math.hypot(px - tx, py - ty)
      if (d < 26 && (!found || d < found.d)) found = { body: b.body, d }
    }
    if (found) onPick(found.body)
  }
  return (
    <svg viewBox="-178 -178 356 356" role="img" aria-label={words.label} onPointerUp={pick} className="block mx-auto aspect-square w-full max-w-104 low:max-w-80 select-none font-ui" data-testid="sky-chart">
      <circle r={EDGE + 26} className="fill-night" />
      <circle r={ring(15)} className="fill-night-low" opacity={0.75} />
      <circle r={ring(70)} className="fill-night" />
      {[0, 30, 60].map((alt) => (
        <circle key={alt} r={ring(alt)} className="fill-none stroke-radar-ring" strokeWidth={alt === 0 ? 2 : 1} />
      ))}
      {Array.from({ length: 36 }, (_, i) => {
        const [a, b] = [polar(i * 10, EDGE), polar(i * 10, EDGE + (i % 3 === 0 ? 7 : 4))]
        return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="stroke-night-ink" strokeWidth={1} />
      })}
      {([[0, words.n], [90, words.e], [180, words.s], [270, words.w]] as const).map(([deg, text]) => {
        const [px, py] = polar(deg, EDGE + 16)
        return (
          <text key={deg} x={px} y={py + 4.5} textAnchor="middle" fontSize={13} className="fill-night-ink font-strong">
            {text}
          </text>
        )
      })}
      {best.map((b) => {
        const [px, py] = place(b)
        return <line key={b.body} x1={0} y1={0} x2={px} y2={py} className="stroke-radar-echo" strokeWidth={1.5} strokeDasharray="5 4" />
      })}
      {sky.map((b) => {
        const [px, py] = place(b)
        const special = b.body === 'sun' || b.body === 'moon'
        return (
          <g key={b.body}>
            {chosen.has(b.body) || b.body === picked ? <circle cx={px} cy={py} r={b.body === picked ? 13 : 10} className="fill-none stroke-radar-echo" strokeWidth={b.body === picked ? 3 : 1.5} /> : null}
            <circle cx={px} cy={py} r={special ? 9 : size(b.mag)} className={b.body === 'sun' ? 'fill-light-yellow' : b.body.startsWith('star:') || b.body === 'moon' ? 'fill-light-white' : 'fill-radar-echo'} />
          </g>
        )
      })}
      {labels.map((l) => (
        <text key={l.body} x={l.x} y={l.y} fontSize={12} className={l.must ? 'fill-light-white font-strong' : 'fill-night-ink'}>
          {l.text}
        </text>
      ))}
    </svg>
  )
}
