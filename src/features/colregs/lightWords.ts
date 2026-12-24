import type { TFunction } from 'i18next'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { type LightArc, type ShipLight, type VesselVariant, isLit, litLights, project, seenFrom } from '@/domain/colregs/vessels'

type T = TFunction<'colregs'>

/** Lights that hang in one line on one mast and shine all round are one signal and one line of the list. */
export interface LightRow {
  key: string
  lights: readonly ShipLight[]
  arc: LightArc
}

export function lightRows(variant: VesselVariant): LightRow[] {
  const rows: { key: string; lights: ShipLight[]; arc: LightArc }[] = []
  for (const l of variant.lights) {
    const key = l.name === 'allround' ? `allround ${l.f} ${l.s}` : l.name === 'deck' ? 'deck' : l.name === 'masthead' ? 'masthead' : l.name
    const row = rows.find((r) => r.key === key)
    if (row) row.lights.push(l)
    else rows.push({ key, lights: [l], arc: l.arc })
  }
  return rows
}

const colours = (t: T, lights: readonly ShipLight[]): string => lights.map((l) => t(`colour.${l.colour}`)).join(', ')

export function rowName(t: T, row: LightRow): string {
  const [first] = row.lights
  if (row.key.startsWith('allround')) return row.lights.length > 1 ? t('light.column', { colours: colours(t, row.lights) }) : t('light.allround', { colour: t(`colour.${first!.colour}`) })
  if (row.key === 'masthead' && row.lights.length > 1) return t('light.mastheads', { count: row.lights.length })
  return t(`light.${first!.name as Exclude<ShipLight['name'], 'allround'>}`)
}

/** Where you are, and what you see from there, in words. By day the shapes, by night the lights from the top down. */
export function useSceneWords(): (variant: VesselVariant, aspect: number, lit: boolean) => string {
  const { t } = useTranslation('colregs')
  return useCallback(
    (variant, aspect, lit) => {
      const from = t(`seenFrom.${seenFrom(aspect)}`)
      if (!lit) return variant.shapes.length === 0 ? t('scene.noShapes', { from }) : t('scene.shapes', { from, list: variant.shapes.map((s) => t(`shape.${s.shape}`)).join(', ') })
      const seen = litLights(variant.lights, aspect)
        .filter((l) => l.name !== 'deck')
        .sort((a, b) => project(b, aspect).y - project(a, aspect).y)
      return t('scene.lights', { from, list: seen.map((l) => t(`colour.${l.colour}`)).join(', ') })
    },
    [t],
  )
}

export const litKey = (variant: VesselVariant, aspect: number): string => variant.lights.map((l) => (isLit(l.arc, aspect) ? 1 : 0)).join('')
