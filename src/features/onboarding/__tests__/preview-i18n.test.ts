import { describe, expect, it } from 'vitest'

import en from '@/i18n/locales/en/onboarding.json'
import fil from '@/i18n/locales/fil/onboarding.json'

import { isOnboardingPreview } from '../preview'

type Tree = { [key: string]: string | Tree }

function keys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) => (typeof value === 'string' ? [`${prefix}${key}`] : keys(value, `${prefix}${key}.`)))
}

describe('preview hook', () => {
  it('is honoured in dev, and in a build only with the demo seed', () => {
    expect(isOnboardingPreview('?preview=1', true)).toBe(true)
    expect(isOnboardingPreview('?preview=1', false)).toBe(false)
    expect(isOnboardingPreview('?seed=demo&preview=1', false)).toBe(true)
    expect(isOnboardingPreview('?seed=demo', true)).toBe(false)
    expect(isOnboardingPreview('', true)).toBe(false)
  })
})

describe('onboarding strings', () => {
  it('has every Filipino key in English (Filipino is a partial mirror)', () => {
    const english = new Set(keys(en as Tree))
    expect(keys(fil as Tree).filter((key) => !english.has(key))).toEqual([])
  })
})
