import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button, EmptyState, FilterChipGroup, ListGroup, ListItem, PillGroup, SearchField } from '@/design/components'
import { ChevronRight, FileText, ICON_SIZES, ICON_STROKE, ListChecks, Plus, Search } from '@/design/icons'
import { categoryLabelKey } from '@/domain/certificatePresets'
import { CERTIFICATE_CATEGORIES } from '@/domain/types'

import { CATEGORY_ICONS } from './categoryIcons'
import {
  type CategoryFilter,
  DEFAULT_FILTERS,
  type RegisterEntry,
  type RegisterFilters,
  STATUS_FILTERS,
  type SortMode,
  type StatusFilter,
  applyFilters,
  categoryCounts,
  groupByCategory,
  maskNumber,
  statusCounts,
} from './model'
import { CertificateStatusChip, DateText, WorkflowTag } from './parts'

export interface RegisterListProps {
  entries: readonly RegisterEntry[]
  filters: RegisterFilters
  onFiltersChange: (filters: RegisterFilters) => void
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  /** bottom: a 56 dp button kept in thumb reach (phone); top: beside the search (list beside the detail). */
  addPlacement?: 'bottom' | 'top'
}

/** Pills always offered; the others appear only while they have matches or are selected. */
const ALWAYS: ReadonlySet<StatusFilter> = new Set(['expired', 'expiring_soon', 'valid', 'no_expiry'])

/** The register list: search, status and category filters, order, then the rows grouped by category. */
export function RegisterList({ entries, filters, onFiltersChange, selectedId, onSelect, onAdd, addPlacement = 'bottom' }: RegisterListProps) {
  const { t } = useTranslation('certificates')
  const shown = applyFilters(entries, filters)
  const groups = groupByCategory(shown)
  const sCounts = statusCounts(entries, filters)
  const cCounts = categoryCounts(entries, filters)
  const set = (patch: Partial<RegisterFilters>): void => onFiltersChange({ ...filters, ...patch })

  if (entries.length === 0) {
    return (
      <div className="flex min-h-full flex-col p-4 medium:p-6" data-testid="cert-list">
        <EmptyState
          data-testid="cert-empty"
          icon={FileText}
          title={t('list.emptyTitle')}
          body={t('list.emptyBody')}
          action={
            <Button variant="primary" size="lg" leadingIcon={Plus} onClick={onAdd} data-testid="cert-add-first">
              {t('list.emptyAction')}
            </Button>
          }
        />
      </div>
    )
  }

  const statusOptions = STATUS_FILTERS.filter((s) => ALWAYS.has(s) || sCounts[s] > 0 || filters.statuses.includes(s)).map((s) => ({
    value: s,
    label: t(`filters.${s}`),
    count: sCounts[s],
  }))
  const categoryOptions = (['all', ...CERTIFICATE_CATEGORIES] as const)
    .filter((c) => c === 'all' || cCounts[c] > 0 || filters.category === c)
    .map((c) => ({ value: c, label: c === 'all' ? t('list.allCategories') : t(categoryLabelKey(c)), count: cCounts[c] }))

  return (
    <div className="flex min-h-full flex-col gap-3 p-4 medium:p-6" data-testid="cert-list">
      {addPlacement === 'top' ? (
        <div>
          <Button variant="primary" leadingIcon={Plus} onClick={onAdd} data-testid="cert-add">
            {t('list.add')}
          </Button>
        </div>
      ) : null}
      <SearchField
        label={t('list.searchLabel')}
        placeholder={t('list.searchPlaceholder')}
        value={filters.query}
        onChange={(query) => set({ query })}
        resultCount={shown.length}
        formatResultCount={(count) => t('list.resultCount', { count })}
        slashShortcut
        data-testid="cert-search"
      />
      <FilterChipGroup<StatusFilter>
        multiple
        label={t('list.statusFilterLabel')}
        options={statusOptions}
        value={filters.statuses}
        onChange={(statuses) => set({ statuses })}
        testId="cert-status-filter"
        layout="scroll"
      />
      <FilterChipGroup<CategoryFilter>
        label={t('list.categoryFilterLabel')}
        options={categoryOptions}
        value={filters.category}
        onChange={(category) => set({ category })}
        testId="cert-category-filter"
        layout="scroll"
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex items-center gap-2">
          <span id="cert-sort-label" className="text-label font-strong text-text-muted">
            {t('list.sortLabel')}
          </span>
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
        </div>
      </div>
      <Link
        to="/me/certificates/next-contract"
        data-testid="cert-next-contract-link"
        className="flex min-h-12 items-center gap-3 rounded-card border border-border bg-surface px-4 py-2 text-body font-strong text-text shadow-(--shadow-1) transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
      >
        <ListChecks aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
        <span className="min-w-0 flex-1">{t('list.nextContractLink')}</span>
        <ChevronRight aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint" />
      </Link>

      {shown.length === 0 ? (
        <EmptyState
          data-testid="cert-no-match"
          icon={Search}
          title={t('list.noMatchTitle')}
          body={t('list.noMatchBody')}
          action={
            <Button variant="tonal" onClick={() => onFiltersChange({ ...DEFAULT_FILTERS, sort: filters.sort })} data-testid="cert-clear-filters">
              {t('list.clearFilters')}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4" data-testid="cert-groups">
          {groups.map((group) => {
            const Icon = CATEGORY_ICONS[group.category]
            const headingId = `cert-group-${group.category}`
            return (
              <section key={group.category} aria-labelledby={headingId} data-testid={`cert-group-${group.category}`}>
                <h2 id={headingId} className="mb-2 flex items-center gap-2 text-label font-strong text-text-muted">
                  <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
                  <span>{t(categoryLabelKey(group.category))}</span>
                  <span className="numerals">{group.entries.length}</span>
                </h2>
                <ListGroup label={t(categoryLabelKey(group.category))} inset={false}>
                  {group.entries.map((entry) => (
                    <CertificateRow key={entry.cert.id} entry={entry} selected={entry.cert.id === selectedId} onSelect={() => onSelect(entry.cert.id)} />
                  ))}
                </ListGroup>
              </section>
            )
          })}
        </div>
      )}

      {addPlacement === 'bottom' ? (
        // In thumb reach at the bottom of the list, over the content (DESIGN.md: primary action 56 dp).
        <div className="pointer-events-none sticky bottom-0 mt-auto flex justify-end pt-2 pb-4">
          <Button variant="primary" size="lg" leadingIcon={Plus} onClick={onAdd} className="pointer-events-auto rounded-fab shadow-(--shadow-2)" data-testid="cert-add">
            {t('list.add')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function CertificateRow({ entry, selected, onSelect }: { entry: RegisterEntry; selected: boolean; onSelect: () => void }) {
  const { t } = useTranslation('certificates')
  const c = entry.cert
  const masked = c.number ? maskNumber(c.number) : ''
  return (
    <ListItem
      data-testid="cert-row"
      data-cert-id={c.id}
      title={entry.label}
      supporting={
        <span className="flex flex-col items-start gap-1">
          <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            {masked ? (
              <span className="numerals whitespace-nowrap">
                <span className="sr-only">{t('detail.number')} </span>
                {masked}
              </span>
            ) : null}
            {c.noExpiry ? <span>{t('list.noExpiry')}</span> : <DateText ymd={c.expiryDate} empty={t('list.noDate')} />}
          </span>
          <WorkflowTag workflow={c.workflow} size="sm" />
        </span>
      }
      trailing={<CertificateStatusChip entry={entry} size="sm" />}
      selected={selected}
      onSelect={onSelect}
    />
  )
}
