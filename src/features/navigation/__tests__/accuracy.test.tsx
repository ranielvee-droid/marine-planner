/**
 * Accuracy guard: each tool's calculation path is driven, through the screen, with a worked example from
 * the navigation core's own tests (src/lib/astro/*.test.ts, ?demo=1 fills the same inputs). The figures the
 * screen shows must equal the core's figures for those inputs, rounded as displayed, and agree with the
 * independent ephemeris (astronomia) within the display rounding. If the UI ever rounds, signs or converts
 * differently from the core, this fails.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import * as astro from '@/lib/astro'
import { findAltitudeCrossing, indSight, sextantFor } from '@/lib/astro/testing/handCalc'
import { independentPlace } from '@/lib/astro/testing/compare'
import { renderWithProviders } from '@/test/utils'

import { loadAstro } from '../astro'
import { GyroTool } from '../tools/GyroTool'
import { AlmanacTool } from '../tools/AlmanacTool'
import { FixTool } from '../tools/FixTool'
import { SightTool } from '../tools/SightTool'

beforeAll(async () => {
  await loadAstro()
})
afterEach(() => cleanup())

const D2R = Math.PI / 180

/** The core names a gyro error in capitals; the screen shows the qualifier in sentence case (craft rule C8). */
const SHOWN = { LOW: 'Low', HIGH: 'High', NIL: 'Nil' } as const

async function ready(testId: string): Promise<HTMLElement> {
  const panel = await screen.findByTestId(testId)
  await waitFor(() => expect(panel).toHaveAttribute('data-state', 'ready'), { timeout: 5000 })
  return panel
}

/** The value shown in a KeyValue row of the panel, by its label. */
function fact(panel: HTMLElement, label: string): string {
  const dt = within(panel).getByText(label, { selector: 'dt' })
  return dt.nextElementSibling?.textContent ?? ''
}

/** The Readout's figure as shown (the rolling digits are generated content; read the aria text). */
function readout(panel: HTMLElement): string {
  return (within(panel).getByTestId(`${panel.dataset.testid}-readout`).textContent ?? '').replace(/\s+/g, '')
}

describe('sight reduction (worked example 1: Sun lower limb, 21 Jun 2026 08:30 UT)', () => {
  it('shows the core’s Ho, Hc, Zn and intercept for the entered sight, and they agree with the independent route', async () => {
    const { db } = await renderWithProviders(<SightTool astro={astro} />, { route: '/navigation/sight?demo=1' })
    const panel = await ready('nav-sight-result')
    const utc = new Date(Date.UTC(2026, 5, 21, 8, 30))
    const dr = { lat: 36 + 20 / 60, lon: -15.5 }
    // The same inputs the screen holds (Hs as typed, to 0.1′).
    const r = astro.reduceSight({ body: 'sun', utc, dr, sextant: { hs: 30 + 26.6 / 60, indexErrorMin: 1.2, heightOfEyeM: 15, limb: 'lower', temperatureC: 10, pressureHPa: 1010 } })
    expect(readout(panel)).toContain(`${Math.abs(r.interceptNm).toFixed(1)}nm`)
    expect(readout(panel)).toContain(r.direction === 'toward' ? 'Toward' : 'Away')
    expect(fact(panel, 'Observed altitude Ho')).toBe(astro.formatDM(r.ho))
    expect(fact(panel, 'Calculated altitude Hc')).toBe(astro.formatDM(r.hc))
    expect(fact(panel, 'True azimuth Zn')).toBe(astro.formatBearing(r.zn))
    // Independent: the actual position 36° 15′ N 15° 24′ W, the sextant reading simulated from it.
    const truth = indSight('sun', utc, 36.25, -15.4)
    const fromDr = indSight('sun', utc, dr.lat, dr.lon)
    const shownZn = Number(fact(panel, 'True azimuth Zn').replace('°', ''))
    expect(Math.abs(shownZn - fromDr.zn)).toBeLessThanOrEqual(0.06)
    const shownIntercept = Number(Number(panel.dataset.intercept).toFixed(1))
    expect(Math.abs(shownIntercept - (truth.alt - fromDr.alt) * 60)).toBeLessThanOrEqual(0.15)
    // The working is the core's steps: corrections first, then the almanac, then Hc and Zn.
    fireEvent.click(within(panel).getByRole('button', { name: 'Show working' }))
    const groups = within(panel).getAllByRole('table').map((t) => t.closest('section')?.getAttribute('data-group'))
    expect(groups).toEqual(['corrections', 'almanac', 'triangle', 'intercept'])
    expect(within(panel).getByText(r.steps.find((s) => s.key === 'gha')?.value ?? 'x')).toBeInTheDocument()
    await db.close()
  })
})

describe('fix from sights (four stars, 15 Jan 2026 20:20 UT)', () => {
  it('shows the core’s fix, within 0.1′ of the actual position 25° N 30° W', async () => {
    const { db } = await renderWithProviders(<FixTool astro={astro} />, { route: '/navigation/fix?demo=1' })
    const panel = await ready('nav-fix-result')
    const utc = new Date(Date.UTC(2026, 0, 15, 20, 20))
    const dr = { lat: 25 + 9 / 60, lon: -(30 + 12 / 60) }
    const hs: [astro.BodyId, number][] = [
      ['star:Capella', 45 + 41.8 / 60],
      ['star:Diphda', 43 + 26.6 / 60],
      ['star:Markab', 48 + 6.7 / 60],
      ['star:Aldebaran', 52 + 47.4 / 60],
    ]
    const fix = astro.fixFromSights(
      hs.map(([body, h]) => ({ body, utc, dr, sextant: { hs: h, indexErrorMin: 0, heightOfEyeM: 18, limb: 'centre', temperatureC: 10, pressureHPa: 1010 } })),
      { lineSigmaNm: 1 },
    )
    const shown = within(panel).getByTestId('nav-fix-readout').textContent ?? ''
    expect(shown).toContain(astro.formatLat(fix.position.lat))
    expect(shown).toContain(astro.formatLon(fix.position.lon))
    expect(astro.formatLat(fix.position.lat)).toBe('25° 00.0′ N')
    expect(astro.formatLon(fix.position.lon)).toBe('030° 00.0′ W')
    expect(fact(panel, 'Angles of cut, smallest and largest')).toBe(`${fix.minAngleOfCutDeg.toFixed(0)}° / ${fix.maxAngleOfCutDeg.toFixed(0)}°`)
    await db.close()
  })
})

describe('gyro error by Sun azimuth (worked gyro example 1)', () => {
  it('shows the core’s true bearing, gyro error, compass error and deviation', async () => {
    const { db } = await renderWithProviders(<GyroTool astro={astro} mode="sunAzimuth" />, { route: '/navigation/sun-azimuth?demo=1' })
    const panel = await ready('nav-sun-azimuth-result')
    const utc = new Date(Date.UTC(2026, 5, 21, 8, 30))
    const r = astro.gyroErrorByTimeAzimuth({ body: 'sun', utc, lat: 36.25, lon: -15.4, gyroBearing: 80.6, compass: { compassBearing: 84, variationDeg: -4.5 } })
    expect(readout(panel)).toContain(`${Math.abs(r.gyro.errorDeg).toFixed(1)}°${SHOWN[r.gyro.name]}`)
    expect(readout(panel)).toContain(SHOWN[r.gyro.name])
    expect(fact(panel, 'True bearing')).toBe(astro.formatBearing(r.trueBearing))
    expect(fact(panel, 'Compass error')).toBe(r.compass?.compassErrorText)
    expect(fact(panel, 'Deviation')).toBe(r.compass?.deviationText)
    // Independent true bearing.
    const ind = indSight('sun', utc, 36.25, -15.4)
    expect(Math.abs(Number(fact(panel, 'True bearing').replace('°', '')) - ind.zn)).toBeLessThanOrEqual(0.06)
    expect(r.gyro.text).toBe('1.4° LOW')
    await db.close()
  })
})

describe('gyro error by amplitude (worked gyro example 2, setting Sun, 10 Aug 2026)', () => {
  it('both conventions: the bearings differ by the correction the screen shows', async () => {
    const { db } = await renderWithProviders(<GyroTool astro={astro} mode="amplitude" />, { route: '/navigation/amplitude?demo=1' })
    let panel = await ready('nav-amplitude-result')
    const utc = new Date(Date.UTC(2026, 7, 10, 22, 28, 40))
    const visible = astro.gyroErrorByAmplitude({ body: 'sun', utc, lat: 20, lon: -60, event: 'setting', convention: 'lowerLimbHalfDiameter', heightOfEyeM: 25, gyroBearing: 287.2 })
    const celestial = astro.gyroErrorByAmplitude({ body: 'sun', utc, lat: 20, lon: -60, event: 'setting', convention: 'celestial', gyroBearing: 287.2 })
    // Default: the visible-horizon practical method (owner decision 1).
    expect(panel).toHaveAttribute('data-convention', 'lowerLimbHalfDiameter')
    expect(fact(panel, 'True bearing')).toBe(astro.formatBearing(visible.trueBearing))
    expect(fact(panel, 'Visible-horizon correction')).toBe(astro.formatSignedDeg(visible.amplitude.correctionDeg, 2))
    expect(fact(panel, 'Amplitude')).toBe(visible.amplitude.name)
    const vBearing = Number(panel.dataset.trueBearing)
    fireEvent.click(screen.getByRole('radio', { name: "Sun's centre on the celestial horizon" }))
    await waitFor(() => expect(screen.getByTestId('nav-amplitude-result')).toHaveAttribute('data-convention', 'celestial'))
    panel = screen.getByTestId('nav-amplitude-result')
    expect(fact(panel, 'True bearing')).toBe(astro.formatBearing(celestial.trueBearing))
    expect(within(panel).queryByText('Visible-horizon correction')).toBeNull()
    expect(Math.abs(vBearing - Number(panel.dataset.trueBearing) - visible.amplitude.correctionDeg)).toBeLessThan(1e-3)
    // Independent: the bearing of the centre on the celestial horizon equals the astronomia azimuth then.
    const cross = findAltitudeCrossing('sun', 20, -60, 0, Date.UTC(2026, 7, 10, 21), Date.UTC(2026, 7, 11))
    const a = Math.asin(Math.sin(indSight('sun', cross, 20, -60).dec * D2R) / Math.cos(20 * D2R)) / D2R
    expect(Math.abs(celestial.amplitude.amplitude - a)).toBeLessThan(0.01)
    await db.close()
  })
})

describe('gyro error by a star or planet (Jupiter, 15 Jan 2026 20:20 UT)', () => {
  it('shows the core’s true bearing, close to the independent azimuth', async () => {
    const { db } = await renderWithProviders(<GyroTool astro={astro} mode="bodyAzimuth" />, { route: '/navigation/body-azimuth?demo=1' })
    const panel = await ready('nav-body-azimuth-result')
    const utc = new Date(Date.UTC(2026, 0, 15, 20, 20))
    const r = astro.gyroErrorByTimeAzimuth({ body: 'jupiter', utc, lat: 25, lon: -30, gyroBearing: 72 })
    expect(fact(panel, 'True bearing')).toBe(astro.formatBearing(r.trueBearing))
    expect(fact(panel, 'Altitude of the body')).toBe(astro.formatDM(r.azimuth.hc))
    expect(readout(panel)).toContain(SHOWN[r.gyro.name])
    const ind = indSight('jupiter', utc, 25, -30)
    expect(Math.abs(r.trueBearing - ind.zn)).toBeLessThan(0.01)
    await db.close()
  })
})

describe('almanac (check date 21 Jun 2026 12:00 UT)', () => {
  it('shows the core’s GHA and Dec, within 0.1′ of the independent ephemeris', async () => {
    const { db } = await renderWithProviders(<AlmanacTool astro={astro} />, { route: '/navigation/almanac?demo=1' })
    const table = await screen.findByTestId('nav-almanac-bodies')
    const utc = new Date(Date.UTC(2026, 5, 21, 12))
    for (const body of ['sun', 'moon', 'venus', 'jupiter'] as const) {
      const p = astro.bodyPosition(body, utc)
      const row = table.querySelector(`tr[data-body="${body}"]`) as HTMLElement
      expect(row).toHaveTextContent(astro.formatHourAngle(p.gha))
      expect(row).toHaveTextContent(astro.formatDec(p.dec))
      const ind = independentPlace(body, utc)
      expect(Math.abs(((p.gha - ind.gha + 540) % 360) - 180) * 60).toBeLessThan(0.1)
      expect(Math.abs(p.dec - ind.dec) * 60).toBeLessThan(0.1)
    }
    const stars = screen.getByTestId('nav-almanac-stars')
    const sirius = stars.querySelector('tr[data-body="star:Sirius"]') as HTMLElement
    expect(sirius).toHaveTextContent(astro.formatHourAngle(astro.bodyPosition('star:Sirius', utc).sha))
    expect(sirius).toHaveTextContent('Check against the Nautical Almanac.')
    await db.close()
  })
})

describe('the worked examples are what the core tests use', () => {
  it('the demo Hs is the simulated sextant reading of worked example 1, to 0.1′', () => {
    const utc = new Date(Date.UTC(2026, 5, 21, 8, 30))
    const t = indSight('sun', utc, 36.25, -15.4)
    const hs = sextantFor(t.alt, { heightOfEyeM: 15, indexErrorMin: 1.2, limb: 'lower', sdMin: t.sdMin, hpMin: t.hpMin })
    expect(astro.formatDM(hs)).toBe('30° 26.6′')
  })
})
