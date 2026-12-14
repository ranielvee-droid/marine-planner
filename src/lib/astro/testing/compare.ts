/**
 * TEST-ONLY: runs the app's almanac and the independent implementation on the same instants and
 * collects the differences (arc-minutes) per body. Shared by crossCheck.test.ts and the report.
 */
import { bodyPosition, ghaAries, NAVIGATIONAL_STARS, PLANETS, starId, type BodyId } from '../almanac'
import { timeScales } from '../time'
import { indGhaAries, indMoon, indPlanet, indStar, indSun, type IndependentPlace } from './independent'

export interface DiffStats {
  n: number
  maxGha: number
  rmsGha: number
  maxDec: number
  rmsDec: number
  /** For stars: SHA differences multiplied by cos(dec), i.e. on the sky. */
  maxShaOnSky?: number
}

/** Difference a − b of two hour angles, arc-minutes, wrapped to (−10800, 10800]. */
export function haDiffMin(a: number, b: number): number {
  let d = (a - b) % 360
  if (d > 180) d -= 360
  if (d <= -180) d += 360
  return d * 60
}

class Acc {
  n = 0
  maxGha = 0
  ssGha = 0
  maxDec = 0
  ssDec = 0
  maxSky = 0
  add(dGha: number, dDec: number, sky?: number) {
    this.n++
    this.maxGha = Math.max(this.maxGha, Math.abs(dGha))
    this.ssGha += dGha * dGha
    this.maxDec = Math.max(this.maxDec, Math.abs(dDec))
    this.ssDec += dDec * dDec
    if (sky !== undefined) this.maxSky = Math.max(this.maxSky, Math.abs(sky))
  }
  stats(star: boolean): DiffStats {
    const s: DiffStats = { n: this.n, maxGha: this.maxGha, rmsGha: Math.sqrt(this.ssGha / this.n), maxDec: this.maxDec, rmsDec: Math.sqrt(this.ssDec / this.n) }
    if (star) s.maxShaOnSky = this.maxSky
    return s
  }
}

export function independentPlace(body: BodyId, utc: Date): IndependentPlace & { sha?: number } {
  const t = timeScales(utc)
  if (body === 'sun') return indSun(t.jdUt1, t.jdTt)
  if (body === 'moon') return indMoon(t.jdUt1, t.jdTt)
  if (body.startsWith('star:')) {
    const star = NAVIGATIONAL_STARS.find((s) => s.name === body.slice(5))
    if (!star) throw new Error(body)
    return indStar(star, t.jdUt1, t.jdTt)
  }
  return indPlanet(body as 'venus', t.jdUt1, t.jdTt)
}

export interface CrossCheckReport {
  instants: number
  aries: DiffStats
  bodies: Record<string, DiffStats>
  /** The 57 stars together (SHA as GHA column), Polaris separately in `bodies`. */
  stars57: DiffStats
}

/** Compare everything on the given instants. Stars: all 58 (57 + Polaris). */
export function crossCheck(instants: readonly Date[]): CrossCheckReport {
  const aries = new Acc()
  const accs = new Map<string, Acc>()
  const stars57 = new Acc()
  const get = (k: string) => {
    let a = accs.get(k)
    if (!a) accs.set(k, (a = new Acc()))
    return a
  }
  for (const utc of instants) {
    const t = timeScales(utc)
    aries.add(haDiffMin(ghaAries(utc), indGhaAries(t.jdUt1)), 0)
    for (const b of ['sun', 'moon', ...PLANETS] as BodyId[]) {
      const app = bodyPosition(b, utc)
      const ind = independentPlace(b, utc)
      get(b).add(haDiffMin(app.gha, ind.gha), (app.dec - ind.dec) * 60)
    }
    for (const s of NAVIGATIONAL_STARS) {
      const app = bodyPosition(starId(s.name), utc)
      const ind = independentPlace(app.body, utc)
      const dSha = haDiffMin(app.sha, ind.sha ?? Number.NaN)
      const dDec = (app.dec - ind.dec) * 60
      const sky = dSha * Math.cos((app.dec * Math.PI) / 180)
      if (s.no === 0) get('Polaris').add(dSha, dDec, sky)
      else stars57.add(dSha, dDec, sky)
      get(`star:${s.name}`).add(dSha, dDec, sky)
    }
  }
  const bodies: Record<string, DiffStats> = {}
  for (const [k, a] of accs) bodies[k] = a.stats(k === 'Polaris' || k.startsWith('star:'))
  return { instants: instants.length, aries: aries.stats(false), bodies, stars57: stars57.stats(true) }
}
