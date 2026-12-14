/**
 * Sight reduction by the intercept method (Marcq St Hilaire), fixes from several position lines,
 * latitude by meridian altitude and latitude by Polaris.
 *
 * Formulas (standard spherical trigonometry of the navigational triangle; see e.g. the Nautical
 * Almanac's own "sight reduction procedures" and Meeus ch. 13):
 * - LHA = GHA + longitude (east positive), normalised to [0°, 360°).
 * - sin Hc = sin L · sin d + cos L · cos d · cos LHA.
 * - Azimuth from true north, clockwise, in every quadrant with a two-argument arctangent:
 *   Zn = atan2(−cos d · sin LHA, cos L · sin d − sin L · cos d · cos LHA), normalised to [0°, 360°).
 *   (LHA 0–180° puts the body west of the meridian, so Zn is 180–360°; LHA 180–360° puts it east.)
 * - Intercept = Ho − Hc in arc-minutes = nautical miles, TOWARD the body when positive.
 * - The position line passes through the intercept point (the DR moved the intercept distance
 *   along Zn) at right angles to Zn.
 * - A fix from n ≥ 2 lines is the least-squares point in a local plane (east/north nautical miles,
 *   mid-latitude scaling): minimise Σ (nᵢ·x − cᵢ)² where nᵢ = (sin Znᵢ, cos Znᵢ) and cᵢ = nᵢ·Pᵢ.
 *   The error ellipse comes from σ²(NᵀN)⁻¹, with σ from the residuals when n ≥ 3, or from an
 *   assumed line accuracy otherwise.
 */
import { bodyPosition, bodyKind, bodyName, findStar, type AlmanacOptions, type BodyId, type BodyPosition } from './almanac'
import {
  AstroInputError,
  assertFinite,
  assertLatitude,
  asind,
  atan2d,
  cosd,
  formatArcmin,
  formatBearing,
  formatDM,
  formatDec,
  formatHourAngle,
  formatLat,
  formatLon,
  norm180,
  norm360,
  sind,
} from './angles'
import { correctAltitude, type AltitudeCorrectionInput, type AltitudeCorrectionResult } from './corrections'
import { step, type Step } from './steps'
import { formatUtc } from './time'

export interface LatLon {
  /** Degrees, north positive. */
  lat: number
  /** Degrees, east positive. */
  lon: number
}

// ---------------------------------------------------------------------------------------------
// The navigational triangle

export interface HcZn {
  /** Calculated altitude, degrees. */
  hc: number
  /** True azimuth, degrees [0, 360). */
  zn: number
  /** Azimuth angle Z (0–180°) and its naming, e.g. N 123.4° W. */
  z: number
  zName: string
  steps: Step[]
  warnings: string[]
}

/** Hc and Zn from latitude, declination and LHA (degrees). */
export function computeHcZn(latDeg: number, decDeg: number, lhaDeg: number): HcZn {
  assertLatitude(latDeg)
  assertLatitude(decDeg, 'declination')
  assertFinite(lhaDeg, 'LHA')
  const lha = norm360(lhaDeg)
  const warnings: string[] = []
  const sinHc = sind(latDeg) * sind(decDeg) + cosd(latDeg) * cosd(decDeg) * cosd(lha)
  const hc = asind(sinHc)
  const y = -cosd(decDeg) * sind(lha)
  const x = cosd(latDeg) * sind(decDeg) - sind(latDeg) * cosd(decDeg) * cosd(lha)
  if (Math.hypot(x, y) < 1e-9) warnings.push('The body is at the zenith (or the observer is at a pole): the azimuth is undefined.')
  const zn = norm360(atan2d(y, x))
  const east = zn < 180
  const z = east ? zn : 360 - zn
  const zName = `N ${z.toFixed(1)}° ${east ? 'E' : 'W'}`
  if (Math.abs(latDeg) > 89.5) warnings.push('Latitude near a pole: azimuths change quickly; the method is not reliable.')
  const steps = [
    step('formulaHc', 'sin Hc = sin L·sin d + cos L·cos d·cos LHA', sinHc.toFixed(6), sinHc, 'ratio'),
    step('hc', 'Calculated altitude Hc', formatDM(hc), hc, 'deg'),
    step('formulaZn', 'tan Z = −cos d·sin LHA ÷ (cos L·sin d − sin L·cos d·cos LHA)', `${y.toFixed(5)} ÷ ${x.toFixed(5)}`),
    step('z', 'Azimuth angle Z', zName, z, 'deg'),
    step('zn', 'True azimuth Zn', formatBearing(zn), zn, 'deg'),
  ]
  return { hc, zn, z, zName, steps, warnings }
}

// ---------------------------------------------------------------------------------------------
// Plane-sailing helpers (short distances: intercepts, fix adjustments)

/** Moves a position `distanceNm` along true bearing `bearingDeg` (mid-latitude sailing). */
export function movePosition(from: LatLon, bearingDeg: number, distanceNm: number): LatLon {
  const dLat = (distanceNm * cosd(bearingDeg)) / 60
  const lat = from.lat + dLat
  const midLat = from.lat + dLat / 2
  const dLon = (distanceNm * sind(bearingDeg)) / (60 * Math.max(1e-6, cosd(midLat)))
  return { lat, lon: norm180(from.lon + dLon) }
}

/** East/north offset in nautical miles of `p` from `origin` (mid-latitude scaling). */
function toLocal(origin: LatLon, p: LatLon): [number, number] {
  const midLat = (origin.lat + p.lat) / 2
  return [norm180(p.lon - origin.lon) * 60 * cosd(midLat), (p.lat - origin.lat) * 60]
}

function fromLocal(origin: LatLon, x: number, y: number): LatLon {
  const lat = origin.lat + y / 60
  const midLat = (origin.lat + lat) / 2
  return { lat, lon: norm180(origin.lon + x / (60 * Math.max(1e-6, cosd(midLat)))) }
}

// ---------------------------------------------------------------------------------------------
// Sight reduction

export interface SextantObservation extends Omit<AltitudeCorrectionInput, 'body' | 'sdMin' | 'hpMin'> {
  /** Override the almanac SD (arc-minutes); normally taken from the almanac. */
  sdMin?: number
  /** Override the almanac HP (arc-minutes); normally taken from the almanac. */
  hpMin?: number
}

export interface SightInput {
  body: BodyId
  /** UT (UTC) of the sight. */
  utc: Date
  /** Dead-reckoning (or assumed) position at the time of the sight. */
  dr: LatLon
  /** Observed altitude Ho in degrees, when already corrected… */
  ho?: number
  /** …or the sextant reading, corrected here with the almanac's SD and HP. */
  sextant?: SextantObservation
  /** UT1 − UTC in seconds, default 0. */
  dut1Seconds?: number
}

export interface LinePosition {
  /** A point on the line: the intercept point. */
  point: LatLon
  /** True azimuth of the body; the line runs at right angles to it. */
  zn: number
  /** Direction of the line (Zn + 90°), degrees [0, 180). The line also runs the opposite way. */
  direction: number
  /** UT of the observation (for running fixes). */
  utc?: Date
  label?: string
}

export interface SightReduction {
  body: BodyId
  name: string
  utc: Date
  dr: LatLon
  position: BodyPosition
  gha: number
  dec: number
  lha: number
  hc: number
  zn: number
  ho: number
  /** Ho − Hc in nautical miles; positive = toward. */
  interceptNm: number
  direction: 'toward' | 'away'
  lop: LinePosition
  correction?: AltitudeCorrectionResult
  steps: Step[]
  warnings: string[]
}

function sdHpFor(pos: BodyPosition): { sdMin?: number; hpMin?: number } {
  const out: { sdMin?: number; hpMin?: number } = {}
  if (pos.sdMin !== undefined) out.sdMin = pos.sdMin
  // Parallax matters for the Sun, Moon, Venus and Mars; for Jupiter and Saturn it is below 0.05′.
  if (pos.hpMin !== undefined && (pos.body === 'sun' || pos.body === 'moon' || pos.body === 'venus' || pos.body === 'mars')) out.hpMin = pos.hpMin
  return out
}

/** Reduces one sight from the DR: Hc, Zn, intercept and the position line. */
export function reduceSight(input: SightInput): SightReduction {
  const { body, utc, dr } = input
  assertLatitude(dr.lat, 'DR latitude')
  assertFinite(dr.lon, 'DR longitude')
  const opts: AlmanacOptions = input.dut1Seconds !== undefined ? { dut1Seconds: input.dut1Seconds } : {}
  const pos = bodyPosition(body, utc, opts)
  const steps: Step[] = []
  const warnings: string[] = []

  steps.push(step('utc', 'UT of sight', formatUtc(utc)))
  steps.push(step('dr', 'DR position', `${formatLat(dr.lat)}  ${formatLon(dr.lon)}`))
  if (pos.kind === 'star') {
    steps.push(step('ghaAries', 'GHA Aries', formatHourAngle(pos.ghaAries), pos.ghaAries, 'deg'))
    steps.push(step('sha', `SHA ${pos.name}`, formatHourAngle(pos.sha), pos.sha, 'deg'))
    steps.push(step('gha', 'GHA = GHA Aries + SHA', formatHourAngle(pos.gha), pos.gha, 'deg'))
  } else {
    steps.push(step('gha', `GHA ${pos.name}`, formatHourAngle(pos.gha), pos.gha, 'deg'))
  }
  steps.push(step('dec', `Dec ${pos.name}`, formatDec(pos.dec), pos.dec, 'deg'))
  const lha = norm360(pos.gha + dr.lon)
  steps.push(step('lha', 'LHA = GHA + longitude (east +, west −)', formatHourAngle(lha), lha, 'deg'))

  let ho: number
  let correction: AltitudeCorrectionResult | undefined
  if (input.sextant) {
    const kind = bodyKind(body)
    const { sdMin: almanacSd, hpMin: almanacHp } = sdHpFor(pos)
    const sdMin = input.sextant.sdMin ?? almanacSd
    const hpMin = input.sextant.hpMin ?? almanacHp
    const corrInput: AltitudeCorrectionInput = { ...input.sextant, body: kind }
    if (sdMin !== undefined) corrInput.sdMin = sdMin
    if (hpMin !== undefined) corrInput.hpMin = hpMin
    correction = correctAltitude(corrInput)
    steps.push(...correction.steps)
    warnings.push(...correction.warnings)
    ho = correction.ho
  } else if (input.ho !== undefined) {
    assertFinite(input.ho, 'Ho')
    if (input.ho < -1 || input.ho > 90) throw new AstroInputError('Ho must be between -1° and 90°')
    ho = input.ho
    steps.push(step('ho', 'Observed altitude Ho', formatDM(ho), ho, 'deg'))
  } else {
    throw new AstroInputError('give either Ho or the sextant observation')
  }

  const tri = computeHcZn(dr.lat, pos.dec, lha)
  steps.push(...tri.steps)
  warnings.push(...tri.warnings)
  const interceptNm = (ho - tri.hc) * 60
  const direction = interceptNm >= 0 ? 'toward' : 'away'
  steps.push(step('intercept', 'Intercept = Ho − Hc', `${Math.abs(interceptNm).toFixed(1)} nm ${direction === 'toward' ? 'TOWARD' : 'AWAY'}`, interceptNm, 'nm'))
  if (Math.abs(interceptNm) > 30) warnings.push('Intercept over 30 nm: re-work the sight from a better DR (or use the fix, which iterates).')
  if (tri.hc > 85) warnings.push('Altitude above 85°: the position line is a small circle; plot it as a circle, not a straight line.')

  const point = movePosition(dr, tri.zn, interceptNm)
  const lop: LinePosition = { point, zn: tri.zn, direction: norm360(tri.zn + 90) % 180, utc, label: pos.name }
  steps.push(step('interceptPoint', 'Intercept point', `${formatLat(point.lat)}  ${formatLon(point.lon)}`))
  steps.push(step('lopDirection', 'Position line runs', `${formatBearing(lop.direction)} / ${formatBearing(lop.direction + 180)}`, lop.direction, 'deg'))

  return {
    body,
    name: bodyName(body),
    utc,
    dr,
    position: pos,
    gha: pos.gha,
    dec: pos.dec,
    lha,
    hc: tri.hc,
    zn: tri.zn,
    ho,
    interceptNm,
    direction,
    lop,
    ...(correction ? { correction } : {}),
    steps,
    warnings,
  }
}

/** The two ends of a position line, `halfLengthNm` either side of its point, for plotting. */
export function lopEndpoints(lop: LinePosition, halfLengthNm = 10): [LatLon, LatLon] {
  return [movePosition(lop.point, lop.direction, halfLengthNm), movePosition(lop.point, lop.direction + 180, halfLengthNm)]
}

// ---------------------------------------------------------------------------------------------
// Fix from several position lines

export interface RunToFix {
  /** UT of the fix: every line is advanced from its own time to this time. */
  utc: Date
  /** Course made good, degrees true. */
  courseDeg: number
  /** Speed made good, knots. */
  speedKn: number
}

export interface FixOptions {
  /** Assumed 1σ accuracy of one position line in nautical miles, for the ellipse with 2 lines. Default 1. */
  lineSigmaNm?: number
  /** Advance (or retard) each line to a common time (running fix). */
  runTo?: RunToFix
}

export interface ErrorEllipse {
  /** 1σ semi-axes in nautical miles. */
  semiMajorNm: number
  semiMinorNm: number
  /** Direction of the major axis, degrees true [0, 180). */
  orientationDeg: number
  /** 'residuals' when σ is estimated from ≥ 3 lines, 'assumed' when it is `lineSigmaNm`. */
  basis: 'residuals' | 'assumed'
}

export interface FixResult {
  position: LatLon
  /** Signed distance (nm) of each line from the fix, in input order. */
  residualsNm: number[]
  /** RMS of the residuals (nm). */
  rmsNm: number
  /** Largest distance of the fix from any line (nm). */
  maxResidualNm: number
  /** Smallest angle of cut between any two lines, degrees (0–90). */
  minAngleOfCutDeg: number
  /** Largest angle of cut between any two lines, degrees (0–90): the strength of the best pair. */
  maxAngleOfCutDeg: number
  ellipse: ErrorEllipse
  /** The lines used, after any run to the fix time. */
  lines: LinePosition[]
  steps: Step[]
  warnings: string[]
}

function runVector(fromUtc: Date | undefined, run: RunToFix | undefined): { bearing: number; distanceNm: number } | undefined {
  if (!run || !fromUtc) return undefined
  const hours = (run.utc.getTime() - fromUtc.getTime()) / 3_600_000
  if (hours === 0) return undefined
  return { bearing: run.courseDeg, distanceNm: run.speedKn * hours }
}

/** Least-squares fix from two or more position lines. */
export function fixFromLops(lines: readonly LinePosition[], opts: FixOptions = {}): FixResult {
  if (lines.length < 2) throw new AstroInputError('a fix needs at least two position lines')
  const run = opts.runTo
  if (run) {
    assertFinite(run.courseDeg, 'course')
    assertFinite(run.speedKn, 'speed')
  }
  const steps: Step[] = []
  const warnings: string[] = []

  // Run each line to the fix time.
  const moved: LinePosition[] = lines.map((l, i) => {
    assertLatitude(l.point.lat, 'line latitude')
    assertFinite(l.zn, 'azimuth')
    const v = runVector(l.utc, run)
    if (!v) return l
    const point = movePosition(l.point, v.bearing, v.distanceNm)
    steps.push(
      step(`run${i}`, `Line ${i + 1}${l.label ? ` (${l.label})` : ''} run ${Math.abs(v.distanceNm).toFixed(1)} nm ${v.distanceNm >= 0 ? 'along' : 'back along'} ${formatBearing(v.bearing)}`, `${formatLat(point.lat)}  ${formatLon(point.lon)}`, v.distanceNm, 'nm'),
    )
    return { ...l, point }
  })

  const origin = moved[0]!.point
  // Normal equations for x = (east, north).
  let a11 = 0
  let a12 = 0
  let a22 = 0
  let b1 = 0
  let b2 = 0
  const rows = moved.map((l) => {
    const nx = sind(l.zn)
    const ny = cosd(l.zn)
    const [px, py] = toLocal(origin, l.point)
    const c = nx * px + ny * py
    a11 += nx * nx
    a12 += nx * ny
    a22 += ny * ny
    b1 += nx * c
    b2 += ny * c
    return { nx, ny, c }
  })
  const det = a11 * a22 - a12 * a12
  // Smallest angle between any two lines.
  let minCut = 90
  let maxCut = 0
  for (let i = 0; i < moved.length; i++) {
    for (let j = i + 1; j < moved.length; j++) {
      const d = Math.abs(norm180(moved[i]!.zn - moved[j]!.zn)) % 180
      const cut = d > 90 ? 180 - d : d
      minCut = Math.min(minCut, cut)
      maxCut = Math.max(maxCut, cut)
    }
  }
  if (det < 1e-6 || maxCut < 1) throw new AstroInputError('the position lines are (nearly) parallel: no fix')
  if (maxCut < 30) warnings.push(`Poor angle of cut (${maxCut.toFixed(0)}° at best): the fix is weak along the lines.`)

  const x = (a22 * b1 - a12 * b2) / det
  const y = (a11 * b2 - a12 * b1) / det
  const residualsNm = rows.map((r) => r.nx * x + r.ny * y - r.c)
  const ss = residualsNm.reduce((s, r) => s + r * r, 0)
  const rmsNm = Math.sqrt(ss / residualsNm.length)
  const maxResidualNm = Math.max(...residualsNm.map(Math.abs))

  // Covariance σ²(NᵀN)⁻¹ and its eigen-decomposition.
  const n = moved.length
  const basis: ErrorEllipse['basis'] = n >= 3 ? 'residuals' : 'assumed'
  const sigma = n >= 3 ? Math.sqrt(ss / (n - 2)) : (opts.lineSigmaNm ?? 1)
  const c11 = (sigma * sigma * a22) / det
  const c22 = (sigma * sigma * a11) / det
  const c12 = (-sigma * sigma * a12) / det
  const tr = c11 + c22
  const disc = Math.sqrt(Math.max(0, ((c11 - c22) / 2) ** 2 + c12 * c12))
  const l1 = tr / 2 + disc
  const l2 = Math.max(0, tr / 2 - disc)
  // Major axis = eigenvector of the larger eigenvalue, (c12, l1 − c11) in (east, north);
  // with no correlation the axes are east (c11) and north (c22). Bearing from north toward east.
  const diagonal = Math.abs(c12) < 1e-15
  const ex = diagonal ? (c11 >= c22 ? 1 : 0) : c12
  const ey = diagonal ? (c11 >= c22 ? 0 : 1) : l1 - c11
  const orientationDeg = norm360(atan2d(ex, ey)) % 180
  const ellipse: ErrorEllipse = { semiMajorNm: Math.sqrt(l1), semiMinorNm: Math.sqrt(l2), orientationDeg, basis }

  const position = fromLocal(origin, x, y)
  moved.forEach((l, i) => {
    const r = residualsNm[i]!
    steps.push(step(`line${i}`, `Line ${i + 1}${l.label ? ` (${l.label})` : ''}: through ${formatLat(l.point.lat)} ${formatLon(l.point.lon)}, Zn ${formatBearing(l.zn)}`, `fix ${Math.abs(r).toFixed(2)} nm off the line`, r, 'nm'))
  })
  steps.push(step('fix', 'Fix (least squares)', `${formatLat(position.lat)}  ${formatLon(position.lon)}`))
  steps.push(
    n === 2
      ? step('angleOfCut', 'Angle of cut', `${minCut.toFixed(0)}°`, minCut, 'deg')
      : step('angleOfCut', 'Angles of cut (smallest / largest pair)', `${minCut.toFixed(0)}° / ${maxCut.toFixed(0)}°`, maxCut, 'deg'),
  )
  if (n >= 3) {
    steps.push(step('rms', 'RMS distance of the fix from the lines', `${rmsNm.toFixed(2)} nm`, rmsNm, 'nm'))
    steps.push(step('maxResidual', 'Largest distance from a line', `${maxResidualNm.toFixed(2)} nm`, maxResidualNm, 'nm'))
  }
  steps.push(
    step(
      'ellipse',
      basis === 'residuals' ? 'Error ellipse (1σ, from the residuals)' : `Error ellipse (1σ, assuming ${sigma.toFixed(1)} nm per line)`,
      `${ellipse.semiMajorNm.toFixed(2)} × ${ellipse.semiMinorNm.toFixed(2)} nm, major axis ${formatBearing(ellipse.orientationDeg, 0)}`,
    ),
  )
  return { position, residualsNm, rmsNm, maxResidualNm, minAngleOfCutDeg: minCut, maxAngleOfCutDeg: maxCut, ellipse, lines: moved, steps, warnings }
}

export interface FixFromSightsResult extends FixResult {
  /** Reductions from the final assumed positions. */
  reductions: SightReduction[]
  iterations: number
}

/**
 * Fix from two or more sights. Each sight is reduced from its DR; the fix is then used as the new
 * DR (run back to each sight's time for a running fix) and the sights reduced again, until the fix
 * moves less than `toleranceNm` (default 0.01 nm, at most `maxIterations`, default 5). Iterating
 * removes the error of treating the position circles as straight lines when intercepts are large.
 */
export function fixFromSights(sights: readonly SightInput[], opts: FixOptions & { maxIterations?: number; toleranceNm?: number } = {}): FixFromSightsResult {
  if (sights.length < 2) throw new AstroInputError('a fix needs at least two sights')
  const maxIterations = opts.maxIterations ?? 5
  const tol = opts.toleranceNm ?? 0.01
  let drs = sights.map((s) => s.dr)
  let reductions = sights.map((s) => reduceSight(s))
  let fix = fixFromLops(
    reductions.map((r) => r.lop),
    opts,
  )
  let iterations = 1
  for (; iterations < maxIterations; iterations++) {
    const fixPos = fix.position
    drs = sights.map((s) => {
      const v = runVector(s.utc, opts.runTo)
      return v ? movePosition(fixPos, v.bearing, -v.distanceNm) : fixPos
    })
    reductions = sights.map((s, i) => reduceSight({ ...s, dr: drs[i]! }))
    const next = fixFromLops(
      reductions.map((r) => r.lop),
      opts,
    )
    const [dx, dy] = toLocal(fix.position, next.position)
    fix = next
    if (Math.hypot(dx, dy) < tol) {
      iterations++
      break
    }
  }
  const steps = [step('iterations', 'Reductions repeated from the fix', String(iterations), iterations), ...fix.steps]
  return { ...fix, steps, reductions, iterations }
}

// ---------------------------------------------------------------------------------------------
// Latitude by meridian altitude and by Polaris

export interface LatitudeResult {
  lat: number
  steps: Step[]
  warnings: string[]
}

/**
 * Latitude by meridian altitude. `bearing` is where the body lies at the meridian passage:
 * 'S' (observer north of the body) gives L = d + z; 'N' gives L = d − z, where z = 90° − Ho.
 * For a lower meridian passage (circumpolar body below the pole) L = Ho + p, named like d, where
 * p = 90° − |d|.
 */
export function latitudeByMeridianAltitude(input: { ho: number; dec: number; bearing: 'N' | 'S'; transit?: 'upper' | 'lower' }): LatitudeResult {
  const { ho, dec, bearing } = input
  assertFinite(ho, 'Ho')
  assertLatitude(dec, 'declination')
  if (ho < 0 || ho > 90) throw new AstroInputError('Ho must be between 0° and 90°')
  const steps: Step[] = [step('ho', 'Meridian altitude Ho', formatDM(ho), ho, 'deg'), step('dec', 'Declination', formatDec(dec), dec, 'deg')]
  const warnings: string[] = []
  let lat: number
  if ((input.transit ?? 'upper') === 'lower') {
    const p = 90 - Math.abs(dec)
    steps.push(step('polarDistance', 'Polar distance p = 90° − |d|', formatDM(p), p, 'deg'))
    lat = Math.sign(dec || 1) * (ho + p)
    steps.push(step('lat', 'Latitude = Ho + p, named as d (lower transit)', formatLat(lat), lat, 'deg'))
  } else {
    const z = 90 - ho
    steps.push(step('zenithDistance', 'Zenith distance z = 90° − Ho', formatDM(z), z, 'deg'))
    lat = bearing === 'S' ? dec + z : dec - z
    steps.push(step('lat', bearing === 'S' ? 'Body bears south: L = d + z' : 'Body bears north: L = d − z', formatLat(lat), lat, 'deg'))
  }
  if (Math.abs(lat) > 90) throw new AstroInputError('the result is beyond a pole: check the bearing (N/S) and the declination name')
  return { lat, steps, warnings }
}

/**
 * Latitude by Polaris, solved directly: find L with sin Ho = sin L sin d + cos L cos d cos LHA
 * (Newton iteration from L = Ho). This is what the Polaris tables (a₀, a₁, a₂) approximate.
 */
export function latitudeByPolaris(input: { ho: number; utc: Date; lon: number; dut1Seconds?: number }): LatitudeResult & { position: BodyPosition; lha: number } {
  assertFinite(input.ho, 'Ho')
  assertFinite(input.lon, 'longitude')
  if (input.ho < 0 || input.ho > 90) throw new AstroInputError('Ho must be between 0° and 90°')
  if (!findStar('Polaris')) throw new AstroInputError('Polaris missing from the catalogue')
  const pos = bodyPosition('star:Polaris', input.utc, input.dut1Seconds !== undefined ? { dut1Seconds: input.dut1Seconds } : {})
  const lha = norm360(pos.gha + input.lon)
  const d = pos.dec
  const target = sind(input.ho)
  let lat = input.ho
  for (let i = 0; i < 20; i++) {
    const f = sind(lat) * sind(d) + cosd(lat) * cosd(d) * cosd(lha) - target
    const fp = (cosd(lat) * sind(d) - sind(lat) * cosd(d) * cosd(lha)) * (Math.PI / 180)
    const delta = f / fp
    lat -= delta
    if (Math.abs(delta) < 1e-10) break
  }
  const warnings: string[] = []
  if (input.ho < 3) warnings.push('Polaris below 3°: refraction is uncertain.')
  const steps = [
    step('ghaAries', 'GHA Aries', formatHourAngle(pos.ghaAries), pos.ghaAries, 'deg'),
    step('lhaAries', 'LHA Aries', formatHourAngle(norm360(pos.ghaAries + input.lon)), norm360(pos.ghaAries + input.lon), 'deg'),
    step('polaris', 'Polaris SHA / Dec', `${formatHourAngle(pos.sha)} / ${formatDec(d)}`),
    step('lha', 'LHA Polaris', formatHourAngle(lha), lha, 'deg'),
    step('ho', 'Observed altitude Ho', formatDM(input.ho), input.ho, 'deg'),
    step('correction', 'Correction to Ho (≡ a₀ + a₁ + a₂ − 1° of the tables)', formatArcmin((lat - input.ho) * 60), (lat - input.ho) * 60, 'arcmin'),
    step('lat', 'Latitude', formatLat(lat), lat, 'deg'),
  ]
  return { lat, steps, warnings, position: pos, lha }
}
