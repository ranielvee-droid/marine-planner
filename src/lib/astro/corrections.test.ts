// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { augmentedMoonSdMin, correctAltitude, dipMin, parallaxInAltitudeMin, refractionFactor, refractionMin } from './corrections'

describe('dip', () => {
  it('is 1.76′ √h', () => {
    expect(dipMin(16)).toBeCloseTo(7.04, 6)
    expect(dipMin(0)).toBe(0)
    expect(dipMin(25)).toBeCloseTo(8.8, 6)
  })
  it('rejects a negative height', () => {
    expect(() => dipMin(-1)).toThrow()
  })
})

describe('refraction (Bennett)', () => {
  it('matches hand values: 34.5′ at 0°, 5.4′ at 10°, 1.7′ at 30°, 1.0′ at 45°, 0 at 90°', () => {
    expect(refractionMin(0)).toBeCloseTo(34.5, 1)
    expect(refractionMin(10)).toBeCloseTo(5.39, 2)
    expect(refractionMin(30)).toBeCloseTo(1.7, 1)
    expect(refractionMin(45)).toBeCloseTo(1.0, 1)
    expect(refractionMin(90)).toBe(0)
  })
  it('cot(Ha + 7.31/(Ha + 4.4)) by hand at 20°', () => {
    const expected = 1 / Math.tan(((20 + 7.31 / 24.4) * Math.PI) / 180)
    expect(refractionMin(20)).toBeCloseTo(expected, 10)
  })
  it('scales with pressure and temperature: (P/1010)(283/(273+T))', () => {
    expect(refractionFactor(10, 1010)).toBe(1)
    expect(refractionFactor(-10, 1030)).toBeCloseTo((1030 / 1010) * (283 / 263), 12)
    expect(refractionMin(5, 30, 990)).toBeCloseTo(refractionMin(5) * (990 / 1010) * (283 / 303), 10)
  })
})

describe('parallax and semi-diameter', () => {
  it('parallax = HP·cos H for small HP; equal to HP on the horizon, 0 at the zenith', () => {
    expect(parallaxInAltitudeMin(0.15, 0)).toBeCloseTo(0.15, 6)
    expect(parallaxInAltitudeMin(57, 90)).toBeCloseTo(0, 9)
    expect(parallaxInAltitudeMin(57, 60)).toBeCloseTo(28.49, 1)
  })
  it('the Moon’s augmentation adds about 0.3′ at 90° and nothing on the horizon', () => {
    expect(augmentedMoonSdMin(15, 55, 0)).toBe(15)
    expect(augmentedMoonSdMin(15, 55, 90) - 15).toBeCloseTo(15 * Math.sin(((55 / 60) * Math.PI) / 180), 9)
  })
})

describe('correctAltitude', () => {
  it('Sun lower limb: every step by hand', () => {
    // Hs 35° 20.0′, IE 1.5′ on the arc, HoE 16 m, SD 16.1′, HP 0.15′.
    const r = correctAltitude({ hs: 35 + 20 / 60, indexErrorMin: 1.5, heightOfEyeM: 16, body: 'sun', limb: 'lower', sdMin: 16.1, hpMin: 0.15 })
    const ha = 35 + 20 / 60 + (-1.5 - 7.04) / 60
    const R = 1 / Math.tan(((ha + 7.31 / (ha + 4.4)) * Math.PI) / 180)
    const h = ha - R / 60
    const p = (Math.asin(Math.sin((0.15 / 60) * (Math.PI / 180)) * Math.cos((h * Math.PI) / 180)) * 180) / Math.PI * 60
    expect(r.ha).toBeCloseTo(ha, 10)
    expect(r.parts.indexCorrection).toBe(-1.5)
    expect(r.parts.dip).toBeCloseTo(-7.04, 10)
    expect(r.parts.refraction).toBeCloseTo(-R, 10)
    expect(r.parts.semiDiameter).toBe(16.1)
    expect(r.parts.parallax).toBeCloseTo(p, 10)
    expect(r.ho).toBeCloseTo(h + (16.1 + p) / 60, 10)
    // Total for this case: -1.5 - 7.04 - 1.36 + 16.1 + 0.12 ≈ +6.3′ (as a printed table would give).
    expect(r.parts.total).toBeCloseTo(6.3, 1)
    expect(r.steps.map((s) => s.key)).toEqual(['hs', 'indexCorrection', 'dip', 'ha', 'refraction', 'semiDiameter', 'parallax', 'totalCorrection', 'ho'])
    expect(r.steps[1]!.label).toContain('on the arc')
    expect(r.warnings).toEqual([])
  })

  it('Sun upper limb subtracts SD; off-the-arc index error is added', () => {
    const r = correctAltitude({ hs: 20, indexErrorMin: -2, heightOfEyeM: 9, body: 'sun', limb: 'upper', sdMin: 15.8, hpMin: 0.15 })
    expect(r.parts.indexCorrection).toBe(2)
    expect(r.parts.semiDiameter).toBe(-15.8)
    expect(r.steps[1]!.label).toContain('off the arc')
  })

  it('star: no SD, no parallax', () => {
    const r = correctAltitude({ hs: 25, heightOfEyeM: 12, body: 'star' })
    expect(r.parts.semiDiameter).toBe(0)
    expect(r.parts.parallax).toBe(0)
    expect(r.ho).toBeCloseTo(25 + (-dipMin(12) - refractionMin(25 - dipMin(12) / 60)) / 60, 10)
  })

  it('Moon lower limb: augmented SD and large parallax', () => {
    const r = correctAltitude({ hs: 40, heightOfEyeM: 15, body: 'moon', limb: 'lower', sdMin: 15.5, hpMin: 56.9 })
    const ha = 40 - dipMin(15) / 60
    const h = ha - refractionMin(ha) / 60
    expect(r.parts.semiDiameter).toBeCloseTo(15.5 * (1 + Math.sin(((56.9 / 60) * Math.PI) / 180) * Math.sin((h * Math.PI) / 180)), 10)
    expect(r.parts.parallax).toBeCloseTo((Math.asin(Math.sin(((56.9 / 60) * Math.PI) / 180) * Math.cos((h * Math.PI) / 180)) * 180 * 60) / Math.PI, 8)
    expect(r.parts.parallax).toBeGreaterThan(43)
    expect(r.steps.some((s) => s.key === 'sdAugmented')).toBe(true)
  })

  it('warns below 5° and refuses impossible input', () => {
    expect(correctAltitude({ hs: 3, heightOfEyeM: 10, body: 'star' }).warnings[0]).toMatch(/below 5°/)
    expect(() => correctAltitude({ hs: 30, heightOfEyeM: 10, body: 'sun', limb: 'lower' })).toThrow(/semi-diameter/)
    expect(() => correctAltitude({ hs: 30, heightOfEyeM: 10, body: 'moon', limb: 'lower', sdMin: 15 })).toThrow(/parallax/)
    expect(() => correctAltitude({ hs: Number.NaN, heightOfEyeM: 10, body: 'star' })).toThrow()
    expect(() => correctAltitude({ hs: 30, indexErrorMin: 45, heightOfEyeM: 10, body: 'star' })).toThrow()
  })
})
