// @vitest-environment node
/**
 * Azimuth, amplitude and gyro / compass error. The two worked gyro examples take their expected
 * true bearings from the independent almanac and astronomia's horizontal conversion.
 */
import { describe, expect, it } from 'vitest'

import {
  amplitude,
  amplitudeObservation,
  compassError,
  gyroError,
  gyroErrorByAmplitude,
  gyroErrorByTimeAzimuth,
  timeAzimuth,
} from './azimuth'
import { findAltitudeCrossing, indSight, testDip, testRefraction } from './testing/handCalc'

describe('amplitude formula', () => {
  it('at L = 0 the amplitude equals the declination', () => {
    for (const d of [-23.4, -10, 0, 5.5, 23.4]) {
      expect(amplitude({ lat: 0, dec: d, event: 'rising' }).amplitude).toBeCloseTo(Math.abs(d), 9)
    }
  })
  it('sin A = sin d / cos L, named E/W then like d, with the true bearing', () => {
    const r = amplitude({ lat: 50, dec: 20, event: 'rising' })
    const a = (Math.asin(Math.sin((20 * Math.PI) / 180) / Math.cos((50 * Math.PI) / 180)) * 180) / Math.PI
    expect(r.amplitude).toBeCloseTo(a, 10)
    expect(r.name).toBe(`E ${a.toFixed(1)}° N`)
    expect(r.trueBearing).toBeCloseTo(90 - a, 10)
    expect(amplitude({ lat: 50, dec: 20, event: 'setting' }).trueBearing).toBeCloseTo(270 + a, 10)
    expect(amplitude({ lat: 50, dec: -20, event: 'rising' }).trueBearing).toBeCloseTo(90 + a, 10)
    expect(amplitude({ lat: 50, dec: -20, event: 'setting' }).trueBearing).toBeCloseTo(270 - a, 10)
    expect(amplitude({ lat: -50, dec: -20, event: 'setting' }).name).toBe(`W ${a.toFixed(1)}° S`)
  })
  it('refuses a body that does not rise or set', () => {
    expect(() => amplitude({ lat: 70, dec: 23, event: 'rising' })).toThrow(/does not rise or set/)
  })
})

describe('gyro, compass error and deviation', () => {
  it('gyro error = true − gyro; LOW when gyro reads less, HIGH when more', () => {
    expect(gyroError({ trueBearing: 100, gyroBearing: 98.5 }).text).toBe('1.5° LOW')
    expect(gyroError({ trueBearing: 100, gyroBearing: 101 }).text).toBe('1.0° HIGH')
    expect(gyroError({ trueBearing: 0.5, gyroBearing: 359.5 }).text).toBe('1.0° LOW')
    expect(gyroError({ trueBearing: 359.5, gyroBearing: 0.5 }).name).toBe('HIGH')
    expect(gyroError({ trueBearing: 90.02, gyroBearing: 90 }).name).toBe('NIL')
  })
  it('compass error = true − compass; deviation = CE − variation', () => {
    // True 120°, variation 5° W, compass 127° → CE 7° W, deviation 2° W, magnetic 125°.
    const r = compassError({ trueBearing: 120, compassBearing: 127, variationDeg: -5 })
    expect(r.compassErrorDeg).toBeCloseTo(-7, 9)
    expect(r.compassErrorText).toBe('7.0° W')
    expect(r.deviationDeg).toBeCloseTo(-2, 9)
    expect(r.deviationText).toBe('2.0° W')
    expect(r.magneticBearing).toBeCloseTo(125, 9)
    // True 045°, variation 3° E, compass 040° → CE 5° E, deviation 2° E.
    const e = compassError({ trueBearing: 45, compassBearing: 40, variationDeg: 3 })
    expect(e.compassErrorText).toBe('5.0° E')
    expect(e.deviationText).toBe('2.0° E')
  })
})

describe('worked gyro example 1: time azimuth of the Sun', () => {
  // Morning, 21 June 2026, 08:30 UT, 36° 15′ N 015° 24′ W. The gyro reads 1.4° less than the true bearing.
  const utc = new Date(Date.UTC(2026, 5, 21, 8, 30))
  const lat = 36.25
  const lon = -15.4
  const ind = indSight('sun', utc, lat, lon)
  const gyroBearing = ind.zn - 1.4

  it('true bearing from the independent route; gyro error 1.4° LOW; compass error and deviation', () => {
    const r = gyroErrorByTimeAzimuth({ body: 'sun', utc, lat, lon, gyroBearing, compass: { compassBearing: ind.zn + 2.0, variationDeg: -4.5 } })
    expect(Math.abs(r.trueBearing - ind.zn)).toBeLessThan(0.01)
    expect(r.gyro.errorDeg).toBeCloseTo(1.4, 1)
    expect(r.gyro.text).toBe('1.4° LOW')
    expect(r.compass!.compassErrorText).toBe('2.0° W')
    expect(r.compass!.deviationText).toBe('2.5° E')
    expect(r.steps.map((s) => s.key)).toEqual([
      'utc',
      'gha',
      'dec',
      'lha',
      'lat',
      'formulaHc',
      'hc',
      'formulaZn',
      'z',
      'zn',
      'trueBearing',
      'gyroBearing',
      'gyroError',
      'trueBearing',
      'variation',
      'magneticBearing',
      'compassBearing',
      'compassError',
      'deviation',
    ])
  })

  it('stars and planets work the same way', () => {
    const t = new Date(Date.UTC(2026, 0, 15, 20, 20))
    for (const body of ['star:Capella', 'jupiter', 'moon'] as const) {
      const i = indSight(body, t, 25, -30)
      const r = timeAzimuth({ body, utc: t, lat: 25, lon: -30 })
      expect(Math.abs(r.zn - i.zn)).toBeLessThan(0.01)
    }
  })
})

describe('worked gyro example 2: amplitude of the setting Sun', () => {
  // 10 August 2026, latitude 20° N, longitude 060° W. The gyro reads 0.8° more than the true bearing.
  const lat = 20
  const lon = -60
  const day = Date.UTC(2026, 7, 10)
  // Sunset at 60° W is near 22:40 UT; search 21:00–24:00 UT.
  const t0 = day + 21 * 3_600_000
  const t1 = day + 24 * 3_600_000

  it('centre on the celestial horizon: the amplitude bearing equals the independent azimuth at that moment', () => {
    const utc = findAltitudeCrossing('sun', lat, lon, 0, t0, t1)
    const ind = indSight('sun', utc, lat, lon)
    expect(Math.abs(ind.alt)).toBeLessThan(1e-4)
    const r = gyroErrorByAmplitude({ body: 'sun', utc, lat, lon, gyroBearing: ind.zn + 0.8 })
    expect(r.amplitude.event).toBe('setting')
    // By hand: sin A = sin d / cos L with the independent declination.
    const a = (Math.asin(Math.sin((ind.dec * Math.PI) / 180) / Math.cos((lat * Math.PI) / 180)) * 180) / Math.PI
    expect(r.amplitude.amplitude).toBeCloseTo(a, 3)
    expect(r.amplitude.name).toBe(`W ${a.toFixed(1)}° N`)
    expect(Math.abs(r.trueBearing - (270 + a))).toBeLessThan(0.002)
    expect(Math.abs(r.trueBearing - ind.zn)).toBeLessThan(0.01)
    expect(r.gyro.text).toBe('0.8° HIGH')
    expect(r.amplitude.correctionDeg).toBe(0)
    expect(r.warnings).toEqual([])
  })

  it('lower limb half a diameter above the visible horizon: the bearing is corrected to the true altitude', () => {
    const heightOfEyeM = 25
    // Independently: the moment the centre is 2 SD above the visible horizon, i.e. true altitude
    // = 2 SD − dip − R(2 SD − dip) + parallax.
    const approx = findAltitudeCrossing('sun', lat, lon, 0, t0, t1)
    const sd = indSight('sun', approx, lat, lon).sdMin!
    const apparent = (2 * sd - testDip(heightOfEyeM)) / 60
    const trueAlt = apparent - testRefraction(apparent) / 60 + (0.15 * Math.cos((apparent * Math.PI) / 180)) / 60
    const utc = findAltitudeCrossing('sun', lat, lon, trueAlt, t0, t1)
    const ind = indSight('sun', utc, lat, lon)
    const r = amplitudeObservation({ body: 'sun', utc, lat, lon, convention: 'lowerLimbHalfDiameter', heightOfEyeM })
    expect(Math.abs(r.trueAltitude - ind.alt) * 60).toBeLessThan(0.1)
    expect(Math.abs(r.trueBearing - ind.zn)).toBeLessThan(0.01)
    // The correction is small (a few hundredths of a degree here) but it is applied, and shown.
    expect(Math.abs(r.correctionDeg)).toBeLessThan(0.2)
    expect(r.steps.some((s) => s.key === 'correction')).toBe(true)
    expect(r.trueAltitude * 60).toBeLessThan(0)
    expect(r.trueAltitude * 60).toBeGreaterThan(-10)
  })

  it('warns when the time puts the body far from the horizon, and needs the height of eye for visible-horizon work', () => {
    const noon = new Date(day + 16 * 3_600_000)
    expect(amplitudeObservation({ body: 'sun', utc: noon, lat, lon }).warnings.join(' ')).toMatch(/not rising or setting/)
    expect(() => amplitudeObservation({ body: 'sun', utc: noon, lat, lon, convention: 'centreOnVisible' })).toThrow(/height of eye/)
  })
})
