// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  dmToDeg,
  formatArcmin,
  formatBearing,
  formatDM,
  formatDec,
  formatHourAngle,
  formatLat,
  formatLon,
  formatSignedDeg,
  nameEW,
  nameNS,
  norm180,
  norm360,
  splitDM,
} from './angles'
import {
  chronometerToUtc,
  formatZoneDescription,
  lmtToUtc,
  parseZoneDescription,
  utcToLmt,
  utcToZoneTime,
  zoneDescriptionFromLongitude,
  zoneTimeToUtc,
} from './time'

describe('angle formatting', () => {
  it('formatDM: degrees and decimal minutes', () => {
    expect(formatDM(123.76)).toBe('123° 45.6′')
    expect(formatDM(0.5)).toBe('0° 30.0′')
    expect(formatDM(-12.5)).toBe('-12° 30.0′')
    expect(formatDM(59.99999)).toBe('60° 00.0′')
    expect(formatDM(-0.0001)).toBe('0° 00.0′')
    expect(formatDM(Number.NaN)).toBe('')
    expect(formatDM(10.123456, 2)).toBe('10° 07.41′')
  })
  it('latitude, longitude and declination naming', () => {
    expect(formatLat(45.205)).toBe('45° 12.3′ N')
    expect(formatLat(-5.5)).toBe('05° 30.0′ S')
    expect(formatLon(-123.76)).toBe('123° 45.6′ W')
    expect(formatLon(190)).toBe('170° 00.0′ W')
    expect(formatLon(-0.0001)).toBe('000° 00.0′ E')
    expect(formatDec(-16.7183)).toBe('S 16° 43.1′')
    expect(formatDec(0)).toBe('N 00° 00.0′')
    expect(nameNS(-1)).toBe('S')
    expect(nameEW(1)).toBe('E')
  })
  it('hour angles, bearings, arc-minutes', () => {
    expect(formatHourAngle(5.5)).toBe('005° 30.0′')
    expect(formatHourAngle(-1)).toBe('359° 00.0′')
    expect(formatHourAngle(359.99999)).toBe('000° 00.0′')
    expect(formatBearing(5.25)).toBe('005.3°')
    expect(formatBearing(359.96)).toBe('000.0°')
    expect(formatArcmin(1.24)).toBe('+1.2′')
    expect(formatArcmin(-3.45)).toBe('-3.5′')
    expect(formatArcmin(0.01)).toBe('0.0′')
    expect(formatSignedDeg(-1.25)).toBe('-1.3°')
  })
  it('normalisation and splitting', () => {
    expect(norm360(-30)).toBe(330)
    expect(norm360(720)).toBe(0)
    expect(norm180(270)).toBe(-90)
    expect(norm180(180)).toBe(180)
    expect(splitDM(12.999999)).toEqual({ deg: 13, min: 0 })
    expect(dmToDeg(12, 30)).toBe(12.5)
    expect(dmToDeg(12, 30, true)).toBe(-12.5)
    expect(dmToDeg(-0, 30)).toBe(-0.5)
    expect(() => dmToDeg(12, 60)).toThrow()
  })
})

describe('zone time, LMT and chronometer', () => {
  it('zone description from longitude: west +, east −', () => {
    expect(zoneDescriptionFromLongitude(-75)).toBe(5)
    expect(zoneDescriptionFromLongitude(120)).toBe(-8)
    expect(zoneDescriptionFromLongitude(7.4)).toBe(0)
    expect(zoneDescriptionFromLongitude(7.6)).toBe(-1)
    expect(Math.abs(zoneDescriptionFromLongitude(180))).toBe(12)
  })
  it('formats and parses ±hh and ±hh:mm', () => {
    expect(formatZoneDescription(5)).toBe('+05')
    expect(formatZoneDescription(-5.5)).toBe('-05:30')
    expect(formatZoneDescription(0)).toBe('0')
    expect(parseZoneDescription('+05')).toBe(5)
    expect(parseZoneDescription('-05:30')).toBe(-5.5)
    expect(parseZoneDescription('-8')).toBe(-8)
    expect(() => parseZoneDescription('5h')).toThrow()
  })
  it('UTC = ZT + ZD and back', () => {
    const r = zoneTimeToUtc({ year: 2026, month: 3, day: 1, hour: 22, minute: 15, second: 0 }, 5)
    expect(r.utc.toISOString()).toBe('2026-03-02T03:15:00.000Z')
    expect(utcToZoneTime(r.utc, 5)).toEqual({ year: 2026, month: 3, day: 1, hour: 22, minute: 15, second: 0 })
    expect(zoneTimeToUtc({ year: 2026, month: 3, day: 1, hour: 6, minute: 0, second: 0 }, -8).utc.toISOString()).toBe('2026-02-28T22:00:00.000Z')
    expect(r.steps.map((s) => s.key)).toEqual(['zt', 'zd', 'utc'])
  })
  it('LMT = UT + longitude in time (east +)', () => {
    const r = lmtToUtc({ year: 2026, month: 6, day: 21, hour: 12, minute: 0, second: 0 }, -15.4)
    // 15.4° W = 1h 01m 36s: UT = 13:01:36.
    expect(r.utc.toISOString()).toBe('2026-06-21T13:01:36.000Z')
    expect(utcToLmt(r.utc, -15.4)).toEqual({ year: 2026, month: 6, day: 21, hour: 12, minute: 0, second: 0 })
    expect(r.steps[1]!.value).toBe('-1h 01m 36s')
  })
  it('chronometer error: fast is subtracted, slow added', () => {
    const reading = new Date(Date.UTC(2026, 0, 1, 10, 0, 0))
    expect(chronometerToUtc(reading, 3).utc.toISOString()).toBe('2026-01-01T09:59:57.000Z')
    expect(chronometerToUtc(reading, -2.5).utc.toISOString()).toBe('2026-01-01T10:00:02.500Z')
    expect(chronometerToUtc(reading, 3).steps[1]!.value).toBe('3.0 s fast (subtract)')
  })
})
