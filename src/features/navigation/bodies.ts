import { useTranslation } from 'react-i18next'

import type { BodyId } from '@/lib/astro'

import type { Astro } from './astro'

export type BodyGroup = 'sunMoon' | 'planets' | 'stars'

export interface BodyOption {
  id: BodyId
  group: BodyGroup
  name: string
  /** Nautical Almanac star number (1–57; 0 = Polaris). */
  no?: number
  mag?: number
  caution: boolean
}

/** Display name of a body: Sun, Moon and planets through i18n; star names are facts and stay as they are. */
export function useBodyName(astro: Astro | null): (id: string | null | undefined) => string {
  const { t } = useTranslation('navigation')
  return (id) => {
    if (!id) return ''
    if (id === 'sun' || id === 'moon' || id === 'venus' || id === 'mars' || id === 'jupiter' || id === 'saturn') return t(`bodies.${id}`)
    if (id.startsWith('star:')) return id.slice(5)
    return astro && astro.isBodyId(id) ? astro.bodyName(id) : id
  }
}

/** Sirius and Rigil Kentaurus: close binaries whose catalogue motion is approximate (owner decision 3). */
export function isCautionBody(astro: Astro, id: string | null | undefined): boolean {
  if (!id || !id.startsWith('star:')) return false
  return astro.findStar(id.slice(5))?.caution === 'binary-orbit'
}

export function bodyOptions(astro: Astro, groups: readonly BodyGroup[], name: (id: string) => string): BodyOption[] {
  const out: BodyOption[] = []
  if (groups.includes('sunMoon')) {
    out.push({ id: 'sun', group: 'sunMoon', name: name('sun'), caution: false }, { id: 'moon', group: 'sunMoon', name: name('moon'), caution: false })
  }
  if (groups.includes('planets')) for (const p of astro.PLANETS) out.push({ id: p, group: 'planets', name: name(p), caution: false })
  if (groups.includes('stars')) {
    const stars = [...astro.NAVIGATIONAL_STARS].sort((a, b) => (a.no === 0 ? 99 : a.no) - (b.no === 0 ? 99 : b.no))
    for (const s of stars) out.push({ id: astro.starId(s.name), group: 'stars', name: s.name, no: s.no, mag: s.mag, caution: 'caution' in s && s.caution === 'binary-orbit' })
  }
  return out
}

/** Search by name (any part, any case) or by almanac number ("18", "No. 18"). */
export function matchesBody(option: { name: string; no?: number }, query: string): boolean {
  const q = query.trim().toLowerCase().replace(/^no\.?\s*/, '')
  if (q === '') return true
  if (/^\d+$/.test(q)) return option.no !== undefined && option.no === Number(q)
  return option.name.toLowerCase().includes(q)
}
