/**
 * Fictional navigation log entries for the demo seed (`?seed=demo`): the worked examples of the navigation
 * core's tests (src/lib/astro/*.test.ts), worked through the same calculation paths as the tools, so the log
 * screenshots show results that agree with an independent ephemeris. The sextant altitudes were simulated
 * from known positions; nothing here is an observation.
 */
import type { NavLogInput } from '@/data/repositories/navLog'

import type { Astro } from './astro'
import { computeAmplitudeGyro, computeFix, computeSight, computeTimeAzimuthGyro, gyroResults, sightResults, type FixSight, type SightRecord } from './calc'
import { demoPosition, type ObservationState, type TimeState } from './inputs'
import { DEMO } from './model'
import { formatZoneDescription } from './parse'

type DemoEntry = Omit<NavLogInput, 'personId' | 'assignmentId'>

const time = (date: string, clock: string): TimeState => ({ mode: 'utc', date, clock, zd: formatZoneDescription(0), chrono: '' })
const obs = (hoe: string, ie: string): ObservationState => ({ hoe, ie, temp: '10', pressure: '1010' })

function sight(astro: Astro, body: string, date: string, clock: string, pos: ReturnType<typeof demoPosition>, hs: string, o: ObservationState): { entry: DemoEntry; record: SightRecord } | null {
  const calc = computeSight(astro, { body: body as SightRecord['body'], limb: 'lower', time: time(date, clock), pos, obs: o, hs }, 0)
  if (calc.status !== 'ready') return null
  const r = calc.reduction
  return {
    record: calc.record,
    entry: {
      kind: 'sight',
      observedAt: r.utc.toISOString(),
      lat: r.dr.lat,
      lon: r.dr.lon,
      body: r.body,
      inputs: { ...calc.record, timeMode: 'utc' },
      results: sightResults(r),
      steps: calc.working,
      warnings: r.warnings,
    },
  }
}

export function buildDemoLogEntries(astro: Astro): DemoEntry[] {
  const out: DemoEntry[] = []
  const s = DEMO.sight
  const sun = sight(astro, s.body, s.date, s.clock, demoPosition(s.lat, s.lon, astro.formatDM), s.hs, obs(s.heightOfEyeM, s.indexErrorMin))
  if (sun) out.push(sun.entry)

  const f = DEMO.fix
  const fixPos = demoPosition(f.lat, f.lon, astro.formatDM)
  const stars = f.sights.map((x) => sight(astro, x.body, f.date, f.clock, fixPos, x.hs, obs(f.heightOfEyeM, f.indexErrorMin)))
  // Two of the star sights are saved on their own (so "Add from the log" has something to offer).
  for (const st of stars.slice(0, 2)) if (st) out.push(st.entry)
  const fixSights: FixSight[] = stars.flatMap((st, i) => (st ? [{ source: 'new' as const, id: `demo-${i}`, record: st.record }] : []))
  const fix = computeFix(astro, { sights: fixSights, running: false, course: '', speed: '' })
  if (fix.status === 'ready') {
    out.push({
      kind: 'fix',
      observedAt: fix.fixUtc.toISOString(),
      lat: fix.fix.position.lat,
      lon: fix.fix.position.lon,
      body: null,
      inputs: { sights: fixSights.map((x) => ({ source: x.source, ...x.record })), running: false, lineSigmaNm: 1 },
      results: {
        lat: fix.fix.position.lat,
        lon: fix.fix.position.lon,
        lines: fixSights.length,
        minAngleOfCutDeg: fix.fix.minAngleOfCutDeg,
        maxAngleOfCutDeg: fix.fix.maxAngleOfCutDeg,
        semiMajorNm: fix.fix.ellipse.semiMajorNm,
        semiMinorNm: fix.fix.ellipse.semiMinorNm,
        ellipseOrientationDeg: fix.fix.ellipse.orientationDeg,
        ellipseBasis: fix.fix.ellipse.basis,
        rmsNm: fix.fix.rmsNm,
        running: false,
      },
      steps: fix.working,
      warnings: fix.fix.warnings,
    })
  }

  const a = DEMO.sunAzimuth
  const az = computeTimeAzimuthGyro(
    astro,
    { body: 'sun', time: time(a.date, a.clock), pos: demoPosition(a.lat, a.lon, astro.formatDM), gyro: a.gyro, compass: { compass: a.compass, variation: a.variation } },
    0,
  )
  if (az.status === 'ready') {
    out.push({
      kind: 'sunAzimuth',
      observedAt: az.time.utc.toISOString(),
      lat: az.position.lat,
      lon: az.position.lon,
      body: 'sun',
      inputs: { body: 'sun', utc: az.time.utc.toISOString(), position: az.position, gyroBearing: az.gyroBearing, compass: az.compass, timeMode: 'utc' },
      results: gyroResults(az),
      steps: az.working,
      warnings: az.check.warnings,
    })
  }

  const m = DEMO.amplitude
  const amp = computeAmplitudeGyro(
    astro,
    {
      body: 'sun',
      time: time(m.date, m.clock),
      pos: demoPosition(m.lat, m.lon, astro.formatDM),
      gyro: m.gyro,
      compass: { compass: '', variation: '' },
      event: m.event,
      convention: 'lowerLimbHalfDiameter',
      hoe: m.heightOfEyeM,
    },
    0,
  )
  if (amp.status === 'ready') {
    out.push({
      kind: 'amplitude',
      observedAt: amp.time.utc.toISOString(),
      lat: amp.position.lat,
      lon: amp.position.lon,
      body: 'sun',
      inputs: { body: 'sun', utc: amp.time.utc.toISOString(), position: amp.position, gyroBearing: amp.gyroBearing, event: m.event, convention: 'lowerLimbHalfDiameter', heightOfEyeM: Number(m.heightOfEyeM), timeMode: 'utc' },
      results: gyroResults(amp),
      steps: amp.working,
      warnings: amp.check.warnings,
    })
  }

  const b = DEMO.bodyAzimuth
  const body = computeTimeAzimuthGyro(
    astro,
    { body: b.body, time: time(b.date, b.clock), pos: demoPosition(b.lat, b.lon, astro.formatDM), gyro: b.gyro, compass: { compass: '', variation: '' } },
    0,
  )
  if (body.status === 'ready') {
    out.push({
      kind: 'bodyAzimuth',
      observedAt: body.time.utc.toISOString(),
      lat: body.position.lat,
      lon: body.position.lon,
      body: b.body,
      inputs: { body: b.body, utc: body.time.utc.toISOString(), position: body.position, gyroBearing: body.gyroBearing, compass: null, timeMode: 'utc' },
      results: gyroResults(body),
      steps: body.working,
      warnings: body.check.warnings,
    })
  }
  return out
}
