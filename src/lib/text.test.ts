import { describe, expect, it } from 'vitest'

import { isValidImo, isValidMmsi, normalizeCallSign, normalizeImo, slugify } from './text'

describe('normalizeImo', () => {
  it('strips the IMO prefix and whitespace', () => {
    expect(normalizeImo('IMO 9074729')).toBe('9074729')
    expect(normalizeImo('imo9074729')).toBe('9074729')
    expect(normalizeImo('IMO: 9074729')).toBe('9074729')
    expect(normalizeImo(' 9074729 ')).toBe('9074729')
    expect(normalizeImo('9074729')).toBe('9074729')
  })

  it('returns null unless exactly seven digits remain', () => {
    expect(normalizeImo('IMO 907472')).toBeNull()
    expect(normalizeImo('90747290')).toBeNull()
    expect(normalizeImo('IMO')).toBeNull()
    expect(normalizeImo('')).toBeNull()
    expect(normalizeImo('907472A')).toBeNull()
  })
})

describe('isValidImo', () => {
  it('accepts numbers whose check digit matches', () => {
    // 9*7 + 0*6 + 7*5 + 4*4 + 7*3 + 2*2 = 139 → 9
    expect(isValidImo('9074729')).toBe(true)
    // 1*7 + 2*6 + 3*5 + 4*4 + 5*3 + 6*2 = 77 → 7
    expect(isValidImo('1234567')).toBe(true)
    // 9*7 + 8*6 + 7*5 + 6*4 + 5*3 + 4*2 = 193 → 3
    expect(isValidImo('9876543')).toBe(true)
    expect(isValidImo('IMO 9074729')).toBe(true)
  })

  it('rejects wrong check digits, bad lengths and a leading zero', () => {
    expect(isValidImo('9074728')).toBe(false)
    expect(isValidImo('9074720')).toBe(false)
    expect(isValidImo('1234568')).toBe(false)
    expect(isValidImo('9876540')).toBe(false)
    expect(isValidImo('0000000')).toBe(false)
    expect(isValidImo('907472')).toBe(false)
    expect(isValidImo('abcdefg')).toBe(false)
  })

  it('agrees with the weighted-sum rule for every check digit', () => {
    for (let check = 0; check <= 9; check++) {
      const candidate = `907472${check}`
      expect(isValidImo(candidate)).toBe(check === 9)
    }
  })
})

describe('isValidMmsi', () => {
  it('requires exactly nine digits', () => {
    expect(isValidMmsi('548123456')).toBe(true)
    expect(isValidMmsi(' 548123456 ')).toBe(true)
    expect(isValidMmsi('54812345')).toBe(false)
    expect(isValidMmsi('5481234567')).toBe(false)
    expect(isValidMmsi('54812345a')).toBe(false)
    expect(isValidMmsi('')).toBe(false)
  })
})

describe('normalizeCallSign', () => {
  it('upper-cases and removes whitespace', () => {
    expect(normalizeCallSign('  du3abc ')).toBe('DU3ABC')
    expect(normalizeCallSign('d u 3')).toBe('DU3')
    expect(normalizeCallSign('')).toBe('')
  })
})

describe('slugify', () => {
  it('builds lowercase dash-separated slugs', () => {
    expect(slugify('Third Officer — Deck/Nav')).toBe('third-officer-deck-nav')
    expect(slugify('  --Hello World--  ')).toBe('hello-world')
    expect(slugify('Ñandú à la carte')).toBe('nandu-a-la-carte')
    expect(slugify('Fire Drill #12 (Q3)')).toBe('fire-drill-12-q3')
    expect(slugify('')).toBe('')
    expect(slugify('***')).toBe('')
  })
})

describe('text (adversarial)', () => {
  it('accepts several real-format IMO numbers whose check digit holds', () => {
    for (const imo of ['9074729', '9176187', '9321483', 'IMO 9321483']) expect(isValidImo(imo), imo).toBe(true)
  })

  it('rejects every wrong check digit for a valid stem', () => {
    for (let d = 0; d <= 9; d++) {
      const candidate = `907472${d}`
      expect(isValidImo(candidate), candidate).toBe(d === 9)
    }
  })

  it('rejects transposed digits, non-ASCII digits and junk', () => {
    for (const bad of ['9704729', '９０７４７２９', '907472', '90747290', 'IMO', '', '0000000', 'IMO 907-4729', '9074729x']) {
      expect(isValidImo(bad), bad).toBe(false)
    }
    expect(normalizeImo('IMO-9074729')).toBe('9074729')
    expect(normalizeImo('IMOIMO 9074729')).toBeNull()
  })

  it('MMSI accepts exactly nine ASCII digits', () => {
    expect(isValidMmsi(' 548123456 ')).toBe(true)
    for (const bad of ['54812345', '5481234567', '548 123 456', '５４８１２３４５６', '', '54812345a']) {
      expect(isValidMmsi(bad), bad).toBe(false)
    }
  })

  it('call signs lose inner whitespace and become upper case', () => {
    expect(normalizeCallSign(' 9v\t ab 1 ')).toBe('9VAB1')
    expect(normalizeCallSign('')).toBe('')
  })

  it('slugify strips diacritics, emoji and leaves no edge dashes', () => {
    expect(slugify('  Señor Pilotó — Ñ  ')).toBe('senor-piloto-n')
    expect(slugify('😀😀')).toBe('')
    expect(slugify('A--B__C')).toBe('a-b-c')
  })
})
