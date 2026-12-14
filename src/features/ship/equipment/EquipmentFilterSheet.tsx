import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, FilterChipGroup, PillGroup, Sheet } from '@/design/components'

import { type CategoryFilter, type EquipmentEntry, type EquipmentFilters, applyFilters, filterChoices } from './model'

export interface EquipmentFilterSheetProps {
  open: boolean
  onClose: () => void
  entries: readonly EquipmentEntry[]
  filters: EquipmentFilters
  onChange: (filters: EquipmentFilters) => void
}

/**
 * The register's Filter sheet: category, location and type. Every choice applies at once, so the list
 * behind it is already right when the sheet closes; the primary names how many items it will show.
 */
export function EquipmentFilterSheet({ open, onClose, entries, filters, onChange }: EquipmentFilterSheetProps) {
  const { t } = useTranslation('ship-equipment')
  const { locations, types } = filterChoices(entries)
  const shown = applyFilters(entries, filters).length
  const set = (patch: Partial<EquipmentFilters>): void => onChange({ ...filters, ...patch })
  const reset = (): void => onChange({ ...filters, category: 'all', locations: [], types: [] })
  const countWhere = (predicate: (e: EquipmentEntry) => boolean): number => entries.filter(predicate).length

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('filterSheet.title')}
      actions={
        <>
          <Button variant="ghost" onClick={reset} data-testid="equipment-filter-reset">
            {t('filterSheet.reset')}
          </Button>
          <Button variant="primary" onClick={onClose} data-testid="equipment-filter-done">
            {t('filterSheet.show', { count: shown })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2" data-testid="equipment-filter-sheet">
        <Group id="equipment-category-label" title={t('filterSheet.category')}>
          <PillGroup<CategoryFilter>
            labelledBy="equipment-category-label"
            label={t('filterSheet.category')}
            options={(['all', 'lsa', 'ffa'] as const).map((c) => ({
              value: c,
              label: c === 'all' ? t('filterSheet.allCategories') : t(`shipregister:categoryShort.${c}`),
              count: c === 'all' ? entries.length : countWhere((e) => e.item.category === c),
            }))}
            value={filters.category}
            onChange={(category) => set({ category })}
            testId="equipment-category-filter"
          />
        </Group>
        {locations.length > 0 ? (
          <Group id="equipment-location-label" title={t('filterSheet.location')}>
            <FilterChipGroup<string>
              multiple
              layout="wrap"
              labelledBy="equipment-location-label"
              label={t('filterSheet.location')}
              options={locations.map((loc) => ({ value: loc, label: loc, count: countWhere((e) => e.item.location.trim() === loc) }))}
              value={filters.locations}
              onChange={(next) => set({ locations: next })}
              testId="equipment-location-filter"
            />
          </Group>
        ) : null}
        <Group id="equipment-type-label" title={t('filterSheet.type')}>
          <FilterChipGroup<string>
            multiple
            layout="wrap"
            labelledBy="equipment-type-label"
            label={t('filterSheet.type')}
            options={types.map((type) => ({ value: type.key, label: type.label, count: countWhere((e) => e.typeKey === type.key) }))}
            value={filters.types}
            onChange={(next) => set({ types: next })}
            testId="equipment-type-filter"
          />
        </Group>
      </div>
    </Sheet>
  )
}

function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 id={id} className="text-label font-strong text-text-muted">
        {title}
      </h3>
      {children}
    </div>
  )
}
