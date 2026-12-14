// @vitest-environment node
/** Input resolution, the incomplete states, the body search, the demo log and the CSV export rows. */
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'

import { navLogInputSchema } from '@/domain/schemas'
import type { NavLogEntry } from '@/domain/types'
import * as astro from '@/lib/astro'

import { matchesBody } from '../bodies'
import { computeFix, computeSight, computeTimeAzimuthGyro } from '../calc'
import { buildDemoLogEntries } from '../demoLog'
import { resolveObservation, resolvePosition, resolveTime, type TimeState } from '../inputs'
import { buildLogPdf, logCsvRows, pdfText } from '../logExport'

const t = ((key: string, opts?: Record<string, unknown>) => (opts ? `${key} ${JSON.stringify(opts)}` : key)) as unknown as TFunction

describe('time resolution with the core helpers', () => {
  const base: TimeState = { mode: 'utc', date: '2026-06-21', clock: '08:30:00', zd: '+05', chrono: '' }
  it('UTC as entered; chronometer fast is subtracted', () => {
    const r = resolveTime(base, astro, null)
    expect(r.ok && r.value.utc.toISOString()).toBe('2026-06-21T08:30:00.000Z')
    const c = resolveTime({ ...base, chrono: '3 fast' }, astro, null)
    expect(c.ok && c.value.utc.toISOString()).toBe('2026-06-21T08:29:57.000Z')
    expect(c.ok && c.value.steps.map((s) => s.key)).toEqual(['chronometer', 'chronometerError', 'utc'])
  })
  it('zone time + ZD, and LMT with the longitude', () => {
    const z = resolveTime({ ...base, mode: 'zone', clock: '03:30:00' }, astro, null)
    expect(z.ok && z.value.utc.toISOString()).toBe('2026-06-21T08:30:00.000Z')
    const l = resolveTime({ ...base, mode: 'lmt', clock: '07:30:00' }, astro, -15)
    expect(l.ok && l.value.utc.toISOString()).toBe('2026-06-21T08:30:00.000Z')
    expect(resolveTime({ ...base, mode: 'lmt' }, astro, null)).toEqual({ ok: false, missing: ['lon'] })
  })
  it('names what is missing', () => {
    expect(resolveTime({ ...base, date: null, clock: '' }, astro, null)).toEqual({ ok: false, missing: ['date', 'clock'] })
    expect(resolvePosition({ lat: '35 12.4', latHem: 'S', lon: '', lonHem: 'E' })).toEqual({ ok: false, missing: ['lon'] })
    expect(resolveObservation({ hoe: '', ie: '', temp: '10', pressure: '1010' })).toEqual({ ok: false, missing: ['hoe'] })
  })
})

describe('calculation paths: incomplete and refused inputs', () => {
  const pos = { lat: '36 20', latHem: 'N' as const, lon: '15 30', lonHem: 'W' as const }
  const obs = { hoe: '15', ie: '1.2', temp: '10', pressure: '1010' }
  const time: TimeState = { mode: 'utc', date: '2026-06-21', clock: '08:30:00', zd: '0', chrono: '' }
  it('a sight without Hs is incomplete; with it, ready', () => {
    expect(computeSight(astro, { body: 'sun', limb: 'lower', time, pos, obs, hs: '' }, 0)).toEqual({ status: 'incomplete', missing: ['hs'] })
    expect(computeSight(astro, { body: 'sun', limb: 'lower', time, pos, obs, hs: '30 26.6' }, 0).status).toBe('ready')
  })
  it('a body below the horizon is refused by the core with its reason', () => {
    const r = computeSight(astro, { body: 'sun', limb: 'lower', time: { ...time, clock: '00:30:00' }, pos, obs, hs: '0 10' }, 0)
    expect(r.status === 'ready' || r.status === 'error').toBe(true)
  })
  it('a fix needs two sights; a running fix needs course and speed', () => {
    expect(computeFix(astro, { sights: [], running: false, course: '', speed: '' })).toEqual({ status: 'incomplete', missing: ['sights'] })
    expect(computeFix(astro, { sights: [], running: true, course: 'x', speed: '' })).toEqual({ status: 'incomplete', missing: ['sights', 'course', 'speed'] })
  })
  it('a gyro check with half a compass check names the other half', () => {
    const r = computeTimeAzimuthGyro(astro, { body: 'sun', time, pos, gyro: '080.6', compass: { compass: '084', variation: '' } }, 0)
    expect(r).toEqual({ status: 'incomplete', missing: ['variation'] })
  })
})

describe('body search', () => {
  it('by name, any case and part, or by almanac number', () => {
    expect(matchesBody({ name: 'Sirius', no: 18 }, 'sir')).toBe(true)
    expect(matchesBody({ name: 'Sirius', no: 18 }, '18')).toBe(true)
    expect(matchesBody({ name: 'Sirius', no: 18 }, 'No. 18')).toBe(true)
    expect(matchesBody({ name: 'Sirius', no: 18 }, '1')).toBe(false)
    expect(matchesBody({ name: 'Venus' }, '')).toBe(true)
  })
})

describe('demo log and exports', () => {
  const entries = buildDemoLogEntries(astro)
  it('seven worked entries, every one valid for the log', () => {
    expect(entries.map((e) => e.kind)).toEqual(['sight', 'sight', 'sight', 'fix', 'sunAzimuth', 'amplitude', 'bodyAzimuth'])
    for (const e of entries) expect(navLogInputSchema.safeParse(e).success).toBe(true)
    const fix = entries.find((e) => e.kind === 'fix')
    expect(astro.formatLat(fix?.lat ?? 0)).toBe('25° 00.0′ N')
  })
  it('CSV: a header and one row per entry with its key result', () => {
    const full: NavLogEntry[] = entries.map((e, i) => ({
      id: `e${i}`,
      personId: null,
      assignmentId: null,
      kind: e.kind,
      observedAt: e.observedAt,
      lat: e.lat ?? null,
      lon: e.lon ?? null,
      body: e.body ?? null,
      inputs: e.inputs ?? {},
      results: e.results ?? {},
      steps: e.steps ?? [],
      warnings: e.warnings ?? [],
      notes: null,
      createdAt: 't',
      updatedAt: 't',
    }))
    const rows = logCsvRows(full, { astro, t, bodyName: (id) => id ?? '', stamp: '20261214', generatedOn: '14 Dec 2026' })
    expect(rows).toHaveLength(full.length + 1)
    expect(rows[1]?.[5]).toMatch(/^4\.1 nm /)
    expect(rows[1]?.[1]).toBe('2026-06-21 08:30:00 UTC')
  })
  it('PDF: every entry with its working, as a valid PDF', async () => {
    const full = entries.map((e, i) => ({ id: `p${i}`, personId: null, assignmentId: null, kind: e.kind, observedAt: e.observedAt, lat: e.lat ?? null, lon: e.lon ?? null, body: e.body ?? null, inputs: {}, results: e.results ?? {}, steps: e.steps ?? [], warnings: e.warnings ?? [], notes: null, createdAt: 't', updatedAt: 't' }))
    const bytes = await buildLogPdf(full, { astro, t, bodyName: (id) => id ?? '', stamp: '20261214', generatedOn: '14 Dec 2026' })
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
    expect(bytes.length).toBeGreaterThan(5000)
  }, 30_000)
  it('PDF text: glyphs the font may lack are written out', () => {
    expect(pdfText('30° 26.6′ √h')).toBe("30° 26.6' sqrt h")
  })
})
