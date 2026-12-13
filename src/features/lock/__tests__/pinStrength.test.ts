import { describe, expect, it } from 'vitest'

import { devLockScopes } from '../devLock'
import { safeNext } from '../paths'
import { isWeakPin } from '../pinStrength'

describe('isWeakPin', () => {
  it.each(['1234', '4321', '0000', '1111', '123456', '987654', '7890', '121212', '1212'])('flags runs, repeats and repeated chunks: %s', (pin) => {
    expect(isWeakPin(pin)).toBe(true)
  })

  it.each(['1987', '2024', '0312', '3112', '250399', '01011990', '19900101'])('flags years and dates: %s', (pin) => {
    expect(isWeakPin(pin)).toBe(true)
  })

  it.each(['3947', '5832', '730946', '48203917'])('accepts PINs with no obvious pattern: %s', (pin) => {
    expect(isWeakPin(pin)).toBe(false)
  })

  it('never judges strings that are not 4-8 digits', () => {
    expect(isWeakPin('12')).toBe(false)
    expect(isWeakPin('12a4')).toBe(false)
  })
})

describe('devLockScopes', () => {
  it('is honoured in dev builds', () => {
    expect(devLockScopes('?lock=app', true)).toEqual(['app'])
    expect(devLockScopes('?lock=app,me', true)).toEqual(['app', 'me'])
  })

  it('needs the demo seed outside dev builds and ignores unknown scopes', () => {
    expect(devLockScopes('?lock=app', false)).toEqual([])
    expect(devLockScopes('?seed=demo&lock=me', false)).toEqual(['me'])
    expect(devLockScopes('?lock=everything', true)).toEqual([])
    expect(devLockScopes('', true)).toEqual([])
  })
})

describe('safeNext', () => {
  it('accepts in-app paths only', () => {
    expect(safeNext('/settings/security')).toBe('/settings/security')
    expect(safeNext('//evil.example')).toBe('/')
    expect(safeNext('https://example.com')).toBe('/')
    expect(safeNext(null)).toBe('/')
  })
})
