// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { readCallSign, readDate, readDateNotBefore, readImo, readMmsi, readMonths, readName, readOptionalText } from '../shipForm'

describe('ship form rules', () => {
  it('requires a name and trims it', () => {
    expect(readName('  MV Test  ')).toEqual({ ok: true, value: 'MV Test' })
    expect(readName('   ')).toEqual({ ok: false, error: 'nameRequired' })
  })

  it('accepts a valid IMO with or without the prefix and rejects a bad check digit', () => {
    expect(readImo('IMO 9074729')).toEqual({ ok: true, value: '9074729' })
    expect(readImo('9074729')).toEqual({ ok: true, value: '9074729' })
    expect(readImo('9074728')).toEqual({ ok: false, error: 'imo' })
    expect(readImo('907472')).toEqual({ ok: false, error: 'imo' })
    expect(readImo('')).toEqual({ ok: true, value: null })
  })

  it('checks MMSI and call sign shapes', () => {
    expect(readMmsi('123 456 789')).toEqual({ ok: true, value: '123456789' })
    expect(readMmsi('12345678')).toEqual({ ok: false, error: 'mmsi' })
    expect(readCallSign(' xm pl1 ')).toEqual({ ok: true, value: 'XMPL1' })
    expect(readCallSign('X')).toEqual({ ok: false, error: 'callSign' })
  })

  it('reads dates, months and optional text', () => {
    expect(readDate('2026-10-01')).toEqual({ ok: true, value: '2026-10-01' })
    expect(readDate('2026-02-30')).toEqual({ ok: false, error: 'date' })
    expect(readDate('')).toEqual({ ok: true, value: null })
    expect(readDate('01/10/2026')).toEqual({ ok: true, value: '2026-10-01' })
    expect(readMonths('6')).toEqual({ ok: true, value: 6 })
    expect(readMonths('61')).toEqual({ ok: false, error: 'months' })
    expect(readMonths('6.5')).toEqual({ ok: false, error: 'months' })
    expect(readOptionalText(5)('  ')).toEqual({ ok: true, value: null })
    expect(readOptionalText(5)('toolong')).toEqual({ ok: false, error: 'tooLong' })
  })

  it('refuses a planned sign-off before the sign-on date', () => {
    const read = readDateNotBefore('2026-10-01', 'plannedBeforeSignOn')
    expect(read('2026-09-30')).toEqual({ ok: false, error: 'plannedBeforeSignOn' })
    expect(read('2026-10-01')).toEqual({ ok: true, value: '2026-10-01' })
    expect(readDateNotBefore(null, 'plannedBeforeSignOn')('2020-01-01').ok).toBe(true)
  })
})
