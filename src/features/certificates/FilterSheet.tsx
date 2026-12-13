import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, FilterChipGroup, PillGroup, Sheet } from '@/design/components'
import { RotateCw, Send } from '@/design/icons'
import { categoryLabelKey } from '@/domain/certificatePresets'
import { CERTIFICATE_CATEGORIES } from '@/domain/types'

import {
  type CategoryFilter,
  HEALTH_FILTERS,
  type RegisterEntry,
  type RegisterFilters,
  type SortMode,
  type StatusFilter,
  WORKFLOW_FILTERS,
  applyFilters,
  categoryCounts,
  statusCounts,
} from './model'

export interface FilterSheetProps {
  open: boolean
  onClose: () => void
  entries: readonly RegisterEntry[]
  filters: RegisterFilters
  onChange: (filters: RegisterFilters) => void
  /** Short windows (phone landscape): the status pills live in here too. */
  withStatus: boolean
}

const WORKFLOW_ICONS = { in_renewal: RotateCw, submitted_to_agency: Send } as const

/**
 * The register's Filter sheet: renewal progress, category and order (and, on short windows, status).
 * Every choice applies at once, so the list behind it is already right when the sheet closes; the
 * primary button names how many documents it will show.
 */
export function FilterSheet({ open, onClose, entries, filters, onChange, withStatus }: FilterSheetProps) {
  const { t } = useTranslation('certificates')
  const sCounts = statusCounts(entries, filters)
  const cCounts = categoryCounts(entries, filters)
  const shown = applyFilters(entries, filters).length
  const set = (patch: Partial<RegisterFilters>): void => onChange({ ...filters, ...patch })
  const health = filters.statuses.filter((s) => (HEALTH_FILTERS as readonly string[]).includes(s))
  const workflow = filters.statuses.filter((s) => (WORKFLOW_FILTERS as readonly string[]).includes(s))

  const reset = (): void => onChange({ ...filters, category: 'all', sort: 'urgent', statuses: withStatus ? [] : health })

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('filterSheet.title')}
      actions={
        <>
          <Button variant="ghost" onClick={reset} data-testid="cert-filter-reset">
            {t('filterSheet.reset')}
          </Button>
          <Button variant="primary" onClick={onClose} data-testid="cert-filter-done">
            {t('filterSheet.show', { count: shown })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2" data-testid="cert-filter-sheet">
        {withStatus ? (
          <Group id="cert-sheet-status-label" title={t('filterSheet.status')}>
            <FilterChipGroup<StatusFilter>
              multiple
              layout="wrap"
              labelledBy="cert-sheet-status-label"
              label={t('filterSheet.status')}
              options={HEALTH_FILTERS.filter((s) => s !== 'no_date' || sCounts[s] > 0 || health.includes(s)).map((s) => ({ value: s, label: t(`filters.${s}`), count: sCounts[s] }))}
              value={health}
              onChange={(next) => set({ statuses: [...next, ...workflow] })}
              testId="cert-sheet-status"
            />
          </Group>
        ) : null}
        <Group id="cert-workflow-filter-label" title={t('filterSheet.workflow')}>
          <FilterChipGroup<StatusFilter>
            multiple
            layout="wrap"
            labelledBy="cert-workflow-filter-label"
            label={t('filterSheet.workflow')}
            options={WORKFLOW_FILTERS.map((s) => ({ value: s, label: t(`workflow.${s}`), icon: WORKFLOW_ICONS[s], count: sCounts[s] }))}
            value={workflow}
            onChange={(next) => set({ statuses: [...health, ...next] })}
            testId="cert-workflow-filter"
          />
        </Group>
        <Group id="cert-category-filter-label" title={t('filterSheet.category')}>
          <FilterChipGroup<CategoryFilter>
            layout="wrap"
            labelledBy="cert-category-filter-label"
            label={t('filterSheet.category')}
            options={(['all', ...CERTIFICATE_CATEGORIES] as const)
              .filter((c) => c === 'all' || cCounts[c] > 0 || filters.category === c)
              .map((c) => ({ value: c, label: c === 'all' ? t('list.allCategories') : t(categoryLabelKey(c)), count: cCounts[c] }))}
            value={filters.category}
            onChange={(category) => set({ category })}
            testId="cert-category-filter"
          />
        </Group>
        <Group id="cert-sort-label" title={t('list.sortLabel')}>
          <PillGroup<SortMode>
            labelledBy="cert-sort-label"
            label={t('list.sortLabel')}
            options={[
              { value: 'urgent', label: t('list.sortUrgent') },
              { value: 'expiry', label: t('list.sortExpiry') },
            ]}
            value={filters.sort}
            onChange={(sort) => set({ sort })}
            testId="cert-sort"
          />
          <p className="mt-1 text-label text-text-muted">{filters.sort === 'urgent' ? t('list.sortUrgentHint') : t('list.sortExpiryHint')}</p>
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
