/**
 * Great circle and rhumb line between two positions, both on a sphere where one minute of arc is one nautical mile, as
 * in the textbook sailings. On the real, slightly flattened Earth (WGS84, as an ECDIS uses) distances differ by up to
 * about 0.5 %.
 */
import { AstroInputError as InputError, acosd, asind, assertFinite, assertLatitude, atan2d, cosd, formatBearing, formatLat, formatLon, norm180, norm360, sind } from '@/lib/astro/angles'
import type { LatLon } from '@/lib/astro/sightReduction'
import { step, type Step } from '@/lib/astro/steps'

/** Great-circle distance in miles and the course at the start. */
export function greatCircle(a: LatLon, b: LatLon): { distance: number; course: number } {
  const dLon = norm180(b.lon - a.lon)
  const y = sind(dLon) * cosd(b.lat)
  const x = cosd(a.lat) * sind(b.lat) - sind(a.lat) * cosd(b.lat) * cosd(dLon)
  const z = sind(a.lat) * sind(b.lat) + cosd(a.lat) * cosd(b.lat) * cosd(dLon)
  return { distance: atan2d(Math.hypot(x, y), z) * 60, course: norm360(atan2d(y, x)) }
}

/** The point `distance` miles along the great circle that leaves `a` on `course`. */
export function alongGreatCircle(a: LatLon, course: number, distance: number): LatLon {
  const d = distance / 60
  const lat = asind(sind(a.lat) * cosd(d) + cosd(a.lat) * sind(d) * cosd(course))
  const lon = a.lon + atan2d(sind(course) * sind(d) * cosd(a.lat), cosd(d) - sind(a.lat) * sind(lat))
  return { lat, lon: norm180(lon) }
}

/** Meridional parts of the sphere, in degrees. */
const stretched = (lat: number): number => (Math.log(Math.tan(((45 + Math.min(89.9999, Math.max(-89.9999, lat)) / 2) * Math.PI) / 180)) * 180) / Math.PI

export function rhumbLine(a: LatLon, b: LatLon): { distance: number; course: number } {
  const dLon = norm180(b.lon - a.lon)
  const dLat = b.lat - a.lat
  const dm = stretched(b.lat) - stretched(a.lat)
  // Along a parallel the stretch is the secant of the latitude.
  const q = Math.abs(dLat) > 1e-7 ? dLat / dm : cosd(a.lat)
  return { distance: Math.hypot(dLat, q * dLon) * 60, course: norm360(atan2d(dLon, Math.abs(dLat) > 1e-7 ? dm : dLat)) }
}

export interface Waypoint extends LatLon {
  /** Miles from the departure. */
  run: number
  /** Rhumb course and distance to the next waypoint; null at the end. */
  course: number | null
  leg: number | null
}

export interface PassageResult {
  gc: { distance: number; initial: number; final: number }
  rhumb: { distance: number; course: number }
  saving: number
  /** The most northern or southern point of the whole circle nearest the track, and whether it lies on the track. */
  vertex: LatLon & { onTrack: boolean }
  /** Highest latitude met on the track. */
  highest: LatLon
  waypoints: Waypoint[]
  /** The waypoint legs added up, sailed as rhumb lines. */
  sailed: number
  steps: Step[]
  warnings: string[]
}

export function solvePassage({ from, to, legMiles }: { from: LatLon; to: LatLon; legMiles: number }): PassageResult {
  for (const p of [from, to]) {
    assertLatitude(p.lat)
    assertFinite(p.lon, 'longitude')
  }
  if (!(legMiles >= 10)) throw new InputError('the legs must be at least 10 miles')
  const gc = greatCircle(from, to)
  if (gc.distance < 0.1) throw new InputError('the two positions are the same')
  if (gc.distance > 60 * 179.9) throw new InputError('the two positions are on opposite sides of the Earth: every great circle is as short')
  const final = norm360(greatCircle(to, from).course + 180)
  const rhumb = rhumbLine(from, to)
  // cos(vertex latitude) = cos L1 · sin C.
  const s = Math.abs(cosd(from.lat) * sind(gc.course))
  const vLat = acosd(Math.min(1, s))
  const side = Math.abs(from.lat) < 1e-9 && Math.abs(to.lat) < 1e-9 ? 1 : from.lat + to.lat >= 0 ? 1 : -1
  const lat = vLat * side
  // Distance to the vertex along the track: tan D = cos C ÷ tan L1 (signed).
  const ahead = atan2d(cosd(gc.course) * cosd(from.lat), sind(from.lat)) + (side < 0 ? 180 : 0)
  const toVertex = norm360(ahead) * 60
  const onTrack = toVertex <= gc.distance
  const v = alongGreatCircle(from, gc.course, toVertex)
  const vertex = { lat, lon: v.lon, onTrack }
  const highest = onTrack ? { lat, lon: v.lon } : Math.abs(from.lat) >= Math.abs(to.lat) ? from : to
  const count = Math.ceil(gc.distance / legMiles - 1e-9)
  const points: { p: LatLon; run: number }[] = Array.from({ length: count }, (_, i) => ({ p: i === 0 ? from : alongGreatCircle(from, gc.course, i * legMiles), run: i * legMiles }))
  points.push({ p: to, run: gc.distance })
  const waypoints = points.map(({ p, run }, i): Waypoint => {
    const next = points[i + 1]
    const leg = next ? rhumbLine(p, next.p) : null
    return { lat: p.lat, lon: p.lon, run, course: leg?.course ?? null, leg: leg?.distance ?? null }
  })
  const sailed = waypoints.reduce((sum, w) => sum + (w.leg ?? 0), 0)
  const warnings: string[] = []
  if (Math.abs(highest.lat) > 60) warnings.push(`The track reaches latitude ${formatLat(highest.lat, 0)}. Check for ice, weather and load line zones.`)
  const dLon = norm180(to.lon - from.lon)
  return {
    gc: { distance: gc.distance, initial: gc.course, final },
    rhumb,
    saving: rhumb.distance - gc.distance,
    vertex,
    highest,
    waypoints,
    sailed,
    steps: [
      step('dLon', 'Difference of longitude', `${Math.abs(dLon).toFixed(3)}° ${dLon < 0 ? 'W' : 'E'}`, dLon, 'deg'),
      step('gcDistance', 'cos D = sin L1·sin L2 + cos L1·cos L2·cos DLo', `${gc.distance.toFixed(1)} nm`, gc.distance, 'nm'),
      step('initial', 'tan C = sin DLo ÷ (cos L1·tan L2 − sin L1·cos DLo)', formatBearing(gc.course), gc.course, 'deg'),
      step('final', 'Final course', formatBearing(final), final, 'deg'),
      step('vertex', 'Vertex: cos Lv = cos L1·sin C', `${formatLat(vertex.lat)}  ${formatLon(vertex.lon)}`),
      step('rhumbCourse', 'Rhumb line: tan C = DLo ÷ DMP', formatBearing(rhumb.course), rhumb.course, 'deg'),
      step('rhumbDistance', 'Rhumb line: distance = DLat ÷ cos C', `${rhumb.distance.toFixed(1)} nm`, rhumb.distance, 'nm'),
    ],
    warnings,
  }
}
