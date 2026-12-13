import { describe, expect, it } from 'vitest'

import { bloodTypeChoice, bloodTypeLabel, readAccountNumber, readEmail, readMeasure, readPhone, readRequired, readSwift, readWhole, sexChoice, telHref } from '../fields'
import { sectionForPath } from '../sections'

describe('Me field rules', () => {
  it('reads e-mail and phone gently', () => {
    expect(readEmail('')).toEqual({ ok: true, value: null })
    expect(readEmail(' sample@example.com ')).toEqual({ ok: true, value: 'sample@example.com' })
    expect(readEmail('sample@example')).toEqual({ ok: false, error: 'email' })
    expect(readPhone('+63 900  000 0000')).toEqual({ ok: true, value: '+63 900 000 0000' })
    expect(readPhone('call me')).toEqual({ ok: false, error: 'phone' })
    expect(telHref('+63 (900) 000-0000')).toBe('tel:+639000000000')
  })

  it('reads measures with a comma or a point, and whole numbers', () => {
    expect(readMeasure(300)('172,5')).toEqual({ ok: true, value: 172.5 })
    expect(readMeasure(300)('301')).toEqual({ ok: false, error: 'number' })
    expect(readMeasure(300)('-1')).toEqual({ ok: false, error: 'number' })
    expect(readWhole(600)('12')).toEqual({ ok: true, value: 12 })
    expect(readWhole(600)('1.5')).toEqual({ ok: false, error: 'wholeNumber' })
    expect(readWhole(600)('')).toEqual({ ok: true, value: null })
  })

  it('reads names, account numbers and SWIFT codes', () => {
    expect(readRequired(10)('  ')).toEqual({ ok: false, error: 'required' })
    expect(readAccountNumber('0001-2345 6789')).toEqual({ ok: true, value: '0001-2345 6789' })
    expect(readAccountNumber('0001/2345')).toEqual({ ok: false, error: 'accountNumber' })
    expect(readSwift('exmp ph m1')).toEqual({ ok: true, value: 'EXMPPHM1' })
    expect(readSwift('EXMP')).toEqual({ ok: false, error: 'swift' })
  })

  it('matches stored choices', () => {
    expect(sexChoice('male')).toBe('Male')
    expect(sexChoice('Other text')).toBeNull()
    expect(bloodTypeChoice('ab-')).toBe('AB-')
    expect(bloodTypeChoice('unknown')).toBe('Unknown')
    expect(bloodTypeLabel('O-')).toBe('O−')
  })

  it('maps paths to sections', () => {
    expect(sectionForPath('/me')).toBe('overview')
    expect(sectionForPath('/me/bank')).toBe('bank')
    expect(sectionForPath('/me/certificates/abc')).toBe('certificates')
    expect(sectionForPath('/me/home-leave')).toBe('contract')
  })
})
