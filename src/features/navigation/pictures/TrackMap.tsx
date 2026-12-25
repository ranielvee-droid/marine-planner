import { useId, useMemo } from 'react'

import { alongGreatCircle, greatCircle, type PassageResult } from '@/lib/bridge/passage'

import { LAND } from '../data/land'
import { line } from './geometry'

type P = { lat: number; lon: number }
const RAD = Math.PI / 180
const EDGE = 164

/** The rings of the land as [lon, lat] degrees, unpacked once. */
const RINGS: readonly (readonly (readonly [number, number])[])[] = LAND.split(',').map((ring) => {
  const v = ring.split(' ').map((n) => Number(n) / 10)
  return Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i]!, v[2 * i + 1]!] as const)
})

const norm = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180
const stretched = (lat: number): number => Math.log(Math.tan(Math.PI / 4 + (Math.max(-84, Math.min(84, lat)) * RAD) / 2)) / RAD

export interface TrackMapProps {
  result: PassageResult
  from: P
  to: P
  /** Miles run along the great circle. */
  at: number
  view: 'globe' | 'chart'
  label: string
  words: { from: string; to: string; vertex: string }
}

/** The great circle and the rhumb line on a globe (the great circle looks straight) and on a Mercator chart (the rhumb line does). */
export function TrackMap({ result, from, to, at, view, label, words }: TrackMapProps) {
  const id = useId()
  const dLon = norm(to.lon - from.lon)
  const tracks = useMemo(() => {
    const gc: P[] = Array.from({ length: 121 }, (_, i) => alongGreatCircle(from, result.gc.initial, (result.gc.distance * i) / 120))
    // Along the rhumb line the stretched latitude grows evenly with the longitude.
    const [m1, m2] = [stretched(from.lat), stretched(to.lat)]
    const rhumb: P[] = Array.from({ length: 121 }, (_, i) => {
      const m = m1 + ((m2 - m1) * i) / 120
      return { lat: (2 * Math.atan(Math.exp(m * RAD)) - Math.PI / 2) / RAD, lon: from.lon + (dLon * i) / 120 }
    })
    return { gc, rhumb }
  }, [dLon, from, result, to])
  const ship = alongGreatCircle(from, result.gc.initial, Math.min(at, result.gc.distance))

  const project = useMemo((): { point: (lon: number, lat: number) => readonly [number, number, boolean]; land: string } => {
    if (view === 'globe') {
      const mid = alongGreatCircle(from, result.gc.initial, result.gc.distance / 2)
      const [s0, c0] = [Math.sin(mid.lat * RAD), Math.cos(mid.lat * RAD)]
      const point = (lon: number, lat: number): readonly [number, number, boolean] => {
        const [l, p] = [(lon - mid.lon) * RAD, lat * RAD]
        const x = Math.cos(p) * Math.sin(l)
        const y = c0 * Math.sin(p) - s0 * Math.cos(p) * Math.cos(l)
        const seen = s0 * Math.sin(p) + c0 * Math.cos(p) * Math.cos(l) >= 0
        // Behind the globe a point rests on the rim, so an outline that goes round the edge stays closed.
        const k = seen ? 1 : 1 / Math.max(1e-6, Math.hypot(x, y))
        return [x * k * EDGE, -y * k * EDGE, seen]
      }
      const land = RINGS.map((ring) => {
        const pts = ring.map(([lon, lat]) => point(lon, lat))
        return pts.some((p) => p[2]) ? `${line(pts.map((p) => [p[0], p[1]] as const))}Z` : ''
      }).join('')
      return { point, land }
    }
    const all = [...tracks.gc.map((p) => ({ lat: p.lat, lon: norm(p.lon - from.lon) })), ...tracks.rhumb.map((p) => ({ lat: p.lat, lon: p.lon - from.lon }))]
    const [w, e] = [Math.min(...all.map((p) => p.lon)), Math.max(...all.map((p) => p.lon))]
    const [s, n] = [stretched(Math.min(...all.map((p) => p.lat))), stretched(Math.max(...all.map((p) => p.lat)))]
    const span = Math.max(e - w, n - s, 4) * 1.25
    const [cx, cy] = [from.lon + (w + e) / 2, (s + n) / 2]
    const k = (2 * EDGE) / span
    const point = (lon: number, lat: number): readonly [number, number, boolean] => [(cx + norm(lon - cx) - cx) * k, -(stretched(lat) - cy) * k, true]
    const land = RINGS.flatMap((ring) =>
      [-360, 0, 360].map((shift) => {
        const pts = ring.map(([lon, lat]) => [(lon + shift - cx) * k, -(stretched(lat) - cy) * k] as const)
        const xs = pts.map((p) => p[0])
        return Math.min(...xs) > EDGE + 10 || Math.max(...xs) < -EDGE - 10 ? '' : `${line(pts)}Z`
      }),
    ).join('')
    return { point, land }
  }, [from, result, tracks, view])

  const globe = view === 'globe'
  /** Breaks the line where it goes behind the globe or over the edge of the chart. */
  const path = (points: readonly P[]): string => {
    let out = ''
    let pen = false
    let last = 0
    for (const p of points) {
      const [x, y, seen] = project.point(p.lon, p.lat)
      if (!seen) pen = false
      else {
        out += `${pen && Math.abs(x - last) < EDGE ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
        pen = true
        last = x
      }
    }
    return out
  }
  const grid = useMemo(() => {
    const lines: P[][] = []
    for (let lon = -180; lon < 180; lon += 30) lines.push(Array.from({ length: 33 }, (_, i) => ({ lon, lat: -80 + i * 5 })))
    for (let lat = -60; lat <= 60; lat += 30) lines.push(Array.from({ length: 73 }, (_, i) => ({ lon: -180 + i * 5, lat })))
    return lines
  }, [])
  // The vertex bulges toward its pole: its name goes on that side, the names of the ends on the other.
  const poleward = result.vertex.lat >= 0 ? -1 : 1
  const dot = (p: P, text: string, key: string, small = false) => {
    const [x, y] = project.point(p.lon, p.lat)
    const right = small ? x < 90 : x < 0
    return (
      <g key={key}>
        <circle cx={x} cy={y} r={small ? 3.5 : 5.5} className={small ? 'fill-surface stroke-accent' : 'fill-accent stroke-surface'} strokeWidth={2} />
        {text ? (
          <text x={x + (right ? 9 : -9)} y={y + ((small ? poleward : -poleward) < 0 ? -10 : 19)} textAnchor={right ? 'start' : 'end'} fontSize={12} strokeWidth={3} paintOrder="stroke" className="fill-text stroke-surface font-strong">
            {text}
          </text>
        ) : null}
      </g>
    )
  }
  const [sx, sy] = project.point(ship.lon, ship.lat)
  const heading = at >= result.gc.distance - 1 ? result.gc.final : greatCircle(ship, to).course
  // The hull points along the line as drawn.
  const ahead = alongGreatCircle(ship, heading, 20)
  const [ax, ay] = project.point(ahead.lon, ahead.lat)
  const turn = (Math.atan2(ax - sx, -(ay - sy)) * 180) / Math.PI
  return (
    <svg viewBox="-172 -172 344 344" role="img" aria-label={label} className="block mx-auto aspect-square w-full max-w-104 low:max-w-80 font-ui" data-testid="track-map" data-view={view}>
      <clipPath id={id}>{globe ? <circle r={EDGE} /> : <rect x={-EDGE} y={-EDGE} width={2 * EDGE} height={2 * EDGE} rx={14} />}</clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x={-172} y={-172} width={344} height={344} className="fill-chart-sea" />
        <path d={grid.map(path).join('')} className="fill-none stroke-chart-line" strokeWidth={0.75} opacity={0.7} />
        <path d={project.land} className="fill-chart-land stroke-edge" strokeWidth={0.6} strokeLinejoin="round" />
        <path d={path(tracks.rhumb)} className="fill-none stroke-text-muted" strokeWidth={2.5} strokeDasharray="6 5" />
        <path d={path(tracks.gc)} className="fill-none stroke-accent" strokeWidth={3} />
        {result.waypoints.slice(1, -1).map((w) => dot(w, '', `w${w.run}`, true))}
        {result.vertex.onTrack ? dot(result.vertex, words.vertex, 'v', true) : null}
        {dot(from, words.from, 'from')}
        {dot(to, words.to, 'to')}
        {at > 0 ? <path d="M0 -11C4 -6 5 -2 5 8H-5C-5 -2 -4 -6 0 -11Z" transform={`translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${turn.toFixed(1)})`} className="fill-ship-hull stroke-surface" strokeWidth={1.5} /> : null}
      </g>
      {globe ? <circle r={EDGE} className="fill-none stroke-edge" strokeWidth={1.5} /> : <rect x={-EDGE} y={-EDGE} width={2 * EDGE} height={2 * EDGE} rx={14} className="fill-none stroke-edge" strokeWidth={1} />}
    </svg>
  )
}
