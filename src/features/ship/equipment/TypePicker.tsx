import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ListGroup, ListItem, Segmented } from '@/design/components'
import { Pencil } from '@/design/icons'
import { LSA_GROUPS, type LsaPreset, lsaPresetsByCategory } from '@/domain/shipPresets'
import type { LsaCategory } from '@/domain/types'

import { presetSummary } from '../register/labels'

export interface TypePickerProps {
  /** Start on this category (a custom type or the current item's). */
  initialCategory?: LsaCategory
  selectedKey?: string | null
  onPick: (preset: LsaPreset) => void
  onCustom: (category: LsaCategory) => void
}

/**
 * The equipment types, grouped (survival craft, radio, pyrotechnics… / portable, fixed systems…), one
 * category at a time so the choice stays short (Hick's law), with a custom type at the end.
 */
export function TypePicker({ initialCategory = 'lsa', selectedKey = null, onPick, onCustom }: TypePickerProps) {
  const { t } = useTranslation('ship-equipment')
  const tAll = (key: string, options?: Record<string, unknown>): string => t(key, options ?? {})
  const [category, setCategory] = useState<LsaCategory>(initialCategory)
  const presets = lsaPresetsByCategory(category)
  const groups = LSA_GROUPS.map((group) => ({ group, presets: presets.filter((p) => p.group === group) })).filter((g) => g.presets.length > 0)
  return (
    <div className="flex flex-col gap-5" data-testid="equipment-type-picker">
      <Segmented<LsaCategory>
        label={t('create.category')}
        fullWidth
        options={[
          { value: 'lsa', label: t('shipregister:categoryShort.lsa') },
          { value: 'ffa', label: t('shipregister:categoryShort.ffa') },
        ]}
        value={category}
        onChange={setCategory}
      />
      {groups.map(({ group, presets: list }) => (
        <section key={group} aria-labelledby={`type-group-${group}`} className="flex flex-col gap-2">
          <h3 id={`type-group-${group}`} className="px-1 text-label font-strong text-text-muted">
            {t(`shipregister:groups.${group}`)}
          </h3>
          <ListGroup inset={false} label={t(`shipregister:groups.${group}`)}>
            {list.map((preset) => (
              <ListItem
                key={preset.key}
                data-testid={`type-${preset.key}`}
                title={t(preset.labelKey)}
                supporting={presetSummary(preset, tAll)}
                selected={preset.key === selectedKey}
                chevron={preset.key !== selectedKey}
                onSelect={() => onPick(preset)}
              />
            ))}
          </ListGroup>
        </section>
      ))}
      <ListGroup label={t('types.customTitle')}>
        <ListItem leadingIcon={Pencil} data-testid="type-custom" title={t('types.customTitle')} supporting={t('types.customBody')} chevron onSelect={() => onCustom(category)} />
      </ListGroup>
    </div>
  )
}
