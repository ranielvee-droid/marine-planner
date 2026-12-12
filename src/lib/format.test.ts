import { describe, expect, it } from 'vitest'

import {
  clamp,
  formatDistanceNm,
  formatLatitude,
  formatLongitude,
  formatNumeral,
  formatPosition,
  maskSensitive,
  padBearing,
} from './format'

describe('maskSensitive', () => {
  it('keeps only the trailing characters', () => {
    expect(maskSensitive('12345678')).toBe('•••• 5678')
    expect(maskSensitive('1234 5678 9012')).toBe('•••• 9012')
    expect(maskSensitive('12345678', 2)).toBe('•••• 78')
    expect(maskSensitive('GB29NWBK60161331926819', 4)).toBe('•••• 6819')
  })

  it('never reveals short values and handles empties', () => {
    expect(maskSensitive('1234')).toBe('••••')
    expect(maskSensitive('12')).toBe('••••')
    expect(maskSensitive('12345678', 0)).toBe('••••')
    expect(maskSensitive('')).toBe('')
    expect(maskSensitive('   ')).toBe('')
  })
})

describe('padBearing', () => {
  it('pads to three digits and normalises the circle', () => {
    expect(padBearing(7)).toBe('007')
    expect(padBearing(0)).toBe('000')
    expect(padBearing(123.4)).toBe('123')
    expect(padBearing(359.5)).toBe('000')
    expect(padBearing(359.4)).toBe('359')
    expect(padBearing(360)).toBe('000')
    expect(padBearing(-10)).toBe('350')
    expect(padBearing(725)).toBe('005')
  })

  it('shows dashes for no value', () => {
    expect(padBearing(Number.NaN)).toBe('---')
    expect(padBearing(Number.POSITIVE_INFINITY)).toBe('---')
  })
})

describe('formatNumeral', () => {
  it('fixes decimals without grouping', () => {
    expect(formatNumeral(3.14159, 2)).toBe('3.14')
    expect(formatNumeral(1234.5, 1)).toBe('1234.5')
    expect(formatNumeral(12, 0)).toBe('12')
    expect(formatNumeral(-2.5, 1)).toBe('-2.5')
  })

  it('never prints negative zero and drops non-finite values', () => {
    expect(formatNumeral(-0, 1)).toBe('0.0')
    expect(formatNumeral(-0.004, 2)).toBe('0.00')
    expect(formatNumeral(Number.NaN, 2)).toBe('')
  })
})

describe('formatLatitude', () => {
  it('prints degrees and decimal minutes with hemisphere', () => {
    expect(formatLatitude(14.58538)).toBe('14°35.123′N')
    expect(formatLatitude(-33.86)).toBe('33°51.600′S')
    expect(formatLatitude(7.5)).toBe('07°30.000′N')
    expect(formatLatitude(0)).toBe('00°00.000′N')
    expect(formatLatitude(14.58538, 1)).toBe('14°35.1′N')
  })

  it('carries 60.000′ into the degrees and clamps the poles', () => {
    expect(formatLatitude(14.9999999)).toBe('15°00.000′N')
    expect(formatLatitude(-59.9999999)).toBe('60°00.000′S')
    expect(formatLatitude(91)).toBe('90°00.000′N')
    expect(formatLatitude(-95)).toBe('90°00.000′S')
    expect(formatLatitude(Number.NaN)).toBe('')
  })
})

describe('formatLongitude', () => {
  it('prints three-digit degrees with hemisphere', () => {
    expect(formatLongitude(120.97427)).toBe('120°58.456′E')
    expect(formatLongitude(-0.1)).toBe('000°06.000′W')
    expect(formatLongitude(-73.9857)).toBe('073°59.142′W')
    expect(formatLongitude(0)).toBe('000°00.000′E')
  })

  it('wraps beyond ±180 and carries the minute edge', () => {
    expect(formatLongitude(190)).toBe('170°00.000′W')
    expect(formatLongitude(-190)).toBe('170°00.000′E')
    expect(formatLongitude(180)).toBe('180°00.000′E')
    expect(formatLongitude(-180)).toBe('180°00.000′E')
    expect(formatLongitude(179.9999999)).toBe('180°00.000′E')
    expect(formatLongitude(Number.NEGATIVE_INFINITY)).toBe('')
  })
})

describe('formatPosition and distance', () => {
  it('joins latitude and longitude', () => {
    expect(formatPosition(14.58538, 120.97427)).toBe('14°35.123′N 120°58.456′E')
    expect(formatPosition(Number.NaN, 120)).toBe('')
  })

  it('formats nautical miles', () => {
    expect(formatDistanceNm(12.345)).toBe('12.3 nm')
    expect(formatDistanceNm(0.05, 2)).toBe('0.05 nm')
    expect(formatDistanceNm(Number.NaN)).toBe('')
  })
})

describe('clamp', () => {
  it('bounds values and treats NaN as the minimum', () => {
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(-5, 0, 10)).toBe(0)
    expect(clamp(15, 0, 10)).toBe(10)
    expect(clamp(Number.NaN, 0, 10)).toBe(0)
  })
})

describe('format (adversarial)', () => {
  it('masks without splitting surrogate pairs and handles odd visible counts', () => {
    expect(maskSensitive('ab😀cd😀', 2)).toBe('•••• d😀')
    expect(maskSensitive('1234 5678 9012', 4)).toBe('•••• 9012')
    expect(maskSensitive('12345', Number.NaN)).toBe('••••')
    expect(maskSensitive('12345', -3)).toBe('••••')
    expect(maskSensitive('12345', 2.9)).toBe('•••• 45')
    expect(maskSensitive('   ')).toBe('')
    expect(maskSensitive('1234')).toBe('••••')
  })

  it('never reveals more than `visible` characters', () => {
    const secret = 'DE89370400440532013000'
    const masked = maskSensitive(secret)
    expect(masked).toBe('•••• 3000')
    expect(masked).not.toContain('8937')
  })

  it('does not throw for silly decimal counts', () => {
    expect(formatNumeral(1.5, 500)).toBe('1.5000000000')
    expect(formatNumeral(1.5, -2)).toBe('2')
    expect(formatNumeral(1.5, Number.NaN)).toBe('2')
    expect(formatLatitude(14.5, 500)).toBe('14°30.0000000000′N')
    expect(formatLatitude(14.5, -1)).toBe('14°30′N')
  })

  it('a tiny negative that rounds to zero is N/E, not S/W', () => {
    expect(formatLatitude(-0.0000001)).toBe('00°00.000′N')
    expect(formatLongitude(-0.0000001)).toBe('000°00.000′E')
    expect(formatLatitude(-0)).toBe('00°00.000′N')
    expect(formatLatitude(-0.001)).toBe('00°00.060′S')
  })

  it('carries 59.9996′ into the next degree in both hemispheres', () => {
    expect(formatLatitude(-(14 + 59.9996 / 60))).toBe('15°00.000′S')
    expect(formatLongitude(-(120 + 59.9999 / 60))).toBe('121°00.000′W')
    expect(formatLatitude(89.9999999)).toBe('90°00.000′N')
    expect(formatLongitude(179.9999999)).toBe('180°00.000′E')
  })

  it('wraps and clamps out-of-range positions', () => {
    expect(formatLatitude(95)).toBe('90°00.000′N')
    expect(formatLatitude(-123)).toBe('90°00.000′S')
    expect(formatLongitude(540)).toBe('180°00.000′E')
    expect(formatLongitude(-190)).toBe('170°00.000′E')
    expect(formatLongitude(190)).toBe('170°00.000′W')
    expect(formatPosition(Number.NaN, 1)).toBe('')
  })

  it('pads bearings at the wrap and for large negative values', () => {
    expect(padBearing(359.4)).toBe('359')
    expect(padBearing(359.5)).toBe('000')
    expect(padBearing(-0.4)).toBe('000')
    expect(padBearing(-721)).toBe('359')
    expect(padBearing(Number.POSITIVE_INFINITY)).toBe('---')
  })

  it('clamp handles inverted and NaN input deterministically', () => {
    expect(clamp(Number.NaN, 0, 10)).toBe(0)
    expect(clamp(Number.NEGATIVE_INFINITY, 0, 10)).toBe(0)
    expect(clamp(5, 0, 0)).toBe(0)
  })

  it('distance never prints -0.0', () => {
    expect(formatDistanceNm(-0.01)).toBe('0.0 nm')
    expect(formatDistanceNm(Number.NaN)).toBe('')
  })
})
