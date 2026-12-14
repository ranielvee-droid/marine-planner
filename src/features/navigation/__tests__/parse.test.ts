// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  formatClock,
  formatZoneDescription,
  parseAngle,
  parseBearing,
  parseChronometerError,
  parseClock,
  parseIndexError,
  parseNumber,
  parseVariation,
  parseZoneDescription,
  signedCoordinate,
} from '../parse'

const deg = (text: string, kind: 'lat' | 'lon' | 'alt' = 'lat') => {
  const r = parseAngle(text, kind)
  return r.ok ? r.value : r.error
}

describe('parseAngle (Postel)', () => {
  it('reads degrees and minutes in the usual forms', () => {
    const expected = 35 + 12.4 / 60
    for (const text of ['35 12.4', '35°12.4\'', '35° 12.4′', '35-12.4', '35:12.4', '35d12.4m', ' 35  12,4 ', '35º12.4']) {
      expect(deg(text)).toEqual({ deg: expected })
    }
    expect(deg('35.5')).toEqual({ deg: 35.5 })
    expect(deg('35.12.4')).toEqual({ deg: 35 + 12.4 / 60 })
    expect(deg('35,12,4')).toEqual({ deg: 35 + 12.4 / 60 })
    expect(deg('35 12 24')).toEqual({ deg: 35 + 12 / 60 + 24 / 3600 })
    expect(deg('015 24.0', 'lon')).toEqual({ deg: 15.4 })
  })
  it('takes a hemisphere letter at either end, or a minus sign, for the toggle', () => {
    expect(deg('35 12.4 N')).toEqual({ deg: 35 + 12.4 / 60, hemisphere: 'N' })
    expect(deg("35°12.4'S")).toEqual({ deg: 35 + 12.4 / 60, hemisphere: 'S' })
    expect(deg('s 35 12.4')).toEqual({ deg: 35 + 12.4 / 60, hemisphere: 'S' })
    expect(deg('-35 12.4')).toEqual({ deg: 35 + 12.4 / 60, hemisphere: 'S' })
    expect(deg('015 24 W', 'lon')).toEqual({ deg: 15.4, hemisphere: 'W' })
    expect(deg('-15.4', 'lon')).toEqual({ deg: 15.4, hemisphere: 'W' })
    expect(deg('35 N', 'lon')).toBe('format')
  })
  it('refuses what it cannot read without guessing', () => {
    expect(deg('')).toBe('empty')
    expect(deg('abc')).toBe('format')
    expect(deg('35 60')).toBe('minutes')
    expect(deg('35 12 60')).toBe('seconds')
    expect(deg('91 00')).toBe('range')
    expect(deg('181', 'lon')).toBe('range')
    expect(deg('35.5 12')).toBe('format')
    expect(deg('N 35 S')).toBe('format')
    expect(deg('-35 N')).toBe('format')
  })
  it('altitudes: 0° to 90°, a small negative allowed', () => {
    expect(deg('30 26.6', 'alt')).toEqual({ deg: 30 + 26.6 / 60 })
    expect(deg('-0 20', 'alt')).toEqual({ deg: -20 / 60 })
    expect(deg('-2', 'alt')).toBe('range')
  })
  it('signs the value from the letter, else the toggle', () => {
    expect(signedCoordinate({ deg: 10 }, 'S')).toBe(-10)
    expect(signedCoordinate({ deg: 10, hemisphere: 'N' }, 'S')).toBe(10)
    expect(signedCoordinate({ deg: 10 }, 'W')).toBe(-10)
  })
})

describe('parseClock', () => {
  it('reads times with seconds in many forms', () => {
    const r = (t: string) => {
      const p = parseClock(t)
      return p.ok ? p.value : p.error
    }
    expect(r('08:30:15')).toBe(30615)
    expect(r('083015')).toBe(30615)
    expect(r('8 30 15')).toBe(30615)
    expect(r('8.30.15')).toBe(30615)
    expect(r('08h30m15s')).toBe(30615)
    expect(r('08:30')).toBe(30600)
    expect(r('0830')).toBe(30600)
    expect(r('08:30:15.5 UTC')).toBe(30615.5)
    expect(r('24:00')).toBe('range')
    expect(r('08:61')).toBe('minutes')
    expect(r('08:30:61')).toBe('seconds')
    expect(r('')).toBe('empty')
    expect(r('noon')).toBe('format')
  })
  it('formats back', () => {
    expect(formatClock(30615)).toBe('08:30:15')
    expect(formatClock(30615.5)).toBe('08:30:15.5')
    expect(formatClock(0)).toBe('00:00:00')
  })
})

describe('numbers, index error, bearings, variation, zone description, chronometer', () => {
  const v = <T,>(p: { ok: true; value: T } | { ok: false; error: string }) => (p.ok ? p.value : p.error)
  it('numbers', () => {
    expect(v(parseNumber('15,5'))).toBe(15.5)
    expect(v(parseNumber('15 m', { unit: /\s*m$/ }))).toBe(15)
    expect(v(parseNumber('x'))).toBe('format')
    expect(v(parseNumber('200', { max: 100 }))).toBe('range')
  })
  it('index error on and off the arc', () => {
    expect(v(parseIndexError('1.2'))).toBe(1.2)
    expect(v(parseIndexError('1.2 on'))).toBe(1.2)
    expect(v(parseIndexError("0.8' off the arc"))).toBe(-0.8)
    expect(v(parseIndexError('-0.8'))).toBe(-0.8)
    expect(v(parseIndexError('31'))).toBe('range')
  })
  it('bearings', () => {
    expect(v(parseBearing('080.6'))).toBe(80.6)
    expect(v(parseBearing('80,6°'))).toBe(80.6)
    expect(v(parseBearing('360'))).toBe(0)
    expect(v(parseBearing('361'))).toBe('range')
  })
  it('variation east positive', () => {
    expect(v(parseVariation('4.5 W'))).toBe(-4.5)
    expect(v(parseVariation('W4.5'))).toBe(-4.5)
    expect(v(parseVariation('4.5°E'))).toBe(4.5)
    expect(v(parseVariation('-4.5'))).toBe(-4.5)
    expect(v(parseVariation('E -4'))).toBe('format')
  })
  it('zone description', () => {
    expect(v(parseZoneDescription('+5'))).toBe(5)
    expect(v(parseZoneDescription('−08'))).toBe(-8)
    expect(v(parseZoneDescription('-05:30'))).toBe(-5.5)
    expect(v(parseZoneDescription('15'))).toBe('range')
    expect(formatZoneDescription(-5.5)).toBe('-05:30')
    expect(formatZoneDescription(8)).toBe('+08')
    expect(formatZoneDescription(0)).toBe('0')
  })
  it('chronometer error fast positive', () => {
    expect(v(parseChronometerError('3 fast'))).toBe(3)
    expect(v(parseChronometerError('2 s slow'))).toBe(-2)
    expect(v(parseChronometerError('-2.5'))).toBe(-2.5)
    expect(v(parseChronometerError('4 s'))).toBe(4)
  })
})
