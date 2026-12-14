import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Card, EmptyState, FactList, FilterChipGroup, FilterPill, Figures, ListGroup, PageContainer, PRESS_LIFT, SearchField, useToastStore } from '@/design/components'
import { cn } from '@/design/cn'
import { formatYmdDisplay } from '@/design/dates'
import { Check, ICON_SIZES, ICON_STROKE, LifeBuoy, ListFilter, Plus, Search } from '@/design/icons'

import { useHiddenOnScrollDown } from '@/features/certificates/layoutHooks'
import { dueLine } from '../register/labels'
import { DueStatusChip, FlagTag } from '../register/parts'
import { EquipmentFilterSheet } from './EquipmentFilterSheet'
import { DEFAULT_FILTERS, type EquipmentEntry, type EquipmentFilters, type EquipmentSection, STATUS_FILTERS, type StatusFilter, applyFilters, listSections, sheetFilterCount, statusCounts } from './model'

export interface EquipmentListProps {
  entries: readonly EquipmentEntry[]
  filters: EquipmentFilters
  onFiltersChange: (filters: EquipmentFilters) => void
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  /** phone: the extended FAB "Add equipment"; panel: a filled button in the list header. */
  layout: 'phone' | 'panel'
  /** An item opened by URL: its row is scrolled into view. */
  revealId?: string | null
}

/**
 * The LSA/FFA register: search, the status pills with counts and the Filter pill (category, location,
 * type), then "Needs attention" and the two categories, each grouped by location. One raised container
 * per section; rows are never cards.
 */
export function EquipmentList({ entries, filters, onFiltersChange, selectedId, onSelect, onAdd, layout, revealId = null }: EquipmentListProps) {
  const { t } = useTranslation('ship-equipment')
  const [sheetOpen, setSheetOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const phone = layout === 'phone'
  const fabHidden = useHiddenOnScrollDown(rootRef, phone && entries.length > 0)
  const toastShowing = useToastStore((s) => s.toasts.length > 0)

  useEffect(() => {
    if (!revealId) return
    const rows = rootRef.current?.querySelectorAll<HTMLElement>('[data-item-id]') ?? []
    Array.from(rows)
      .find((node) => node.dataset.itemId === revealId)
      ?.scrollIntoView?.({ block: 'nearest' })
  }, [revealId])

  if (entries.length === 0) {
    return (
      <div className="relative flex min-h-full flex-col" data-testid="equipment-list">
        <PageContainer variant="dashboard" className="flex flex-1 flex-col justify-center">
          <EmptyState
            data-testid="equipment-empty"
            icon={LifeBuoy}
            title={t('list.emptyTitle')}
            body={t('list.emptyBody')}
            action={
              <Button variant="primary" size="lg" leadingIcon={Plus} onClick={onAdd} data-testid="equipment-add-first">
                {t('list.emptyAction')}
              </Button>
            }
          />
        </PageContainer>
      </div>
    )
  }

  const shown = applyFilters(entries, filters)
  const sections = listSections(shown)
  const counts = statusCounts(entries, filters)
  const sheetCount = sheetFilterCount(filters)
  // Pills that would always read 0 (no flagged items, nothing undated) stay away until they mean something.
  const statusValues = STATUS_FILTERS.filter((s) => (s !== 'flagged' && s !== 'no_date') || counts[s] > 0 || filters.statuses.includes(s))

  return (
    <div ref={rootRef} className="relative flex min-h-full flex-col" data-testid="equipment-list">
      <PageContainer variant="dashboard" className={cn('flex flex-col gap-3', phone && 'pb-24')}>
        {phone ? null : (
          <div className="flex">
            <Button variant="primary" leadingIcon={Plus} onClick={onAdd} data-testid="equipment-add">
              {t('list.add')}
            </Button>
          </div>
        )}
        <SearchField
          label={t('list.searchLabel')}
          placeholder={t('list.searchPlaceholder')}
          value={filters.query}
          onChange={(query) => onFiltersChange({ ...filters, query })}
          resultCount={shown.length}
          formatResultCount={(count) => t('list.resultCount', { count })}
          slashShortcut
          containerClassName="min-w-0"
          data-testid="equipment-search"
        />
        <div className="flex min-w-0 items-center gap-2">
          <FilterPill
            label={t('list.filter')}
            icon={ListFilter}
            selected={false}
            count={sheetCount > 0 ? sheetCount : undefined}
            aria-haspopup="dialog"
            aria-label={sheetCount > 0 ? t('list.filterActive', { count: sheetCount }) : t('list.filter')}
            onClick={() => setSheetOpen(true)}
            className="shrink-0"
            data-testid="equipment-filter-open"
          />
          <FilterChipGroup<StatusFilter>
            multiple
            layout="scroll"
            label={t('list.statusFilterLabel')}
            options={statusValues.map((s) => ({ value: s, label: t(`filters.${s}`), count: counts[s] }))}
            value={filters.statuses}
            onChange={(statuses) => onFiltersChange({ ...filters, statuses })}
            testId="equipment-status-filter"
            className="min-w-0 flex-1"
          />
        </div>

        {shown.length === 0 ? (
          <EmptyState
            data-testid="equipment-no-match"
            icon={Search}
            title={t('list.noMatchTitle')}
            body={t('list.noMatchBody')}
            action={
              <Button variant="tonal" onClick={() => onFiltersChange(DEFAULT_FILTERS)} data-testid="equipment-clear-filters">
                {t('list.clearFilters')}
              </Button>
            }
          />
        ) : (
          <div className="mt-1 flex flex-col gap-6" data-testid="equipment-groups">
            {sections.map((section) => (
              <Section key={section.key} section={section} selectedId={selectedId} onSelect={onSelect} />
            ))}
          </div>
        )}
      </PageContainer>

      {phone ? (
        <div
          className={cn(
            'fixed right-[calc(var(--spacing)*4+var(--safe-right))] bottom-[calc(var(--spacing)*20+var(--safe-bottom))] z-30 transition-[translate,opacity] duration-(--duration-2) ease-out motion-reduce:transition-none',
            (fabHidden || toastShowing) && 'pointer-events-none translate-y-[calc(100%+var(--spacing)*24)] opacity-0',
          )}
          aria-hidden={fabHidden || toastShowing || undefined}
        >
          <Button
            {...PRESS_LIFT}
            variant="primary"
            size="lg"
            leadingIcon={Plus}
            onClick={onAdd}
            tabIndex={fabHidden || toastShowing ? -1 : undefined}
            className="rounded-fab"
            data-testid="equipment-add"
          >
            {t('list.add')}
          </Button>
        </div>
      ) : null}

      <EquipmentFilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)} entries={entries} filters={filters} onChange={onFiltersChange} />
    </div>
  )
}

function Section({ section, selectedId, onSelect }: { section: EquipmentSection; selectedId: string | null; onSelect: (id: string) => void }) {
  const { t } = useTranslation('ship-equipment')
  const attention = section.key === 'attention'
  const title = attention ? t('list.attention') : t(`shipregister:categories.${section.key}`)
  const headingId = `equipment-group-${section.key}-title`
  return (
    <section aria-labelledby={headingId} data-testid={`equipment-group-${section.key}`}>
      <h2 id={headingId} className="mb-2 flex items-baseline gap-2 px-1 text-label font-strong text-text">
        <span>{title}</span>
        <span className="numerals font-figure text-text-muted">{section.entries.length}</span>
      </h2>
      <Card padding="none" className="overflow-hidden">
        {section.groups.map((group, index) => (
          <div key={group.location || '-'} className={cn(index > 0 && 'border-t border-divider')}>
            {attention ? null : (
              <h3 className="px-4 pt-3 pb-1 text-label font-strong text-text-muted" data-testid="equipment-location">
                {group.location || t('list.noLocation')}
              </h3>
            )}
            <ListGroup variant="plain" inset={false} label={attention ? title : group.location || t('list.noLocation')}>
              {group.entries.map((entry) => (
                <EquipmentRow key={entry.item.id} entry={entry} showLocation={attention} selected={entry.item.id === selectedId} onSelect={() => onSelect(entry.item.id)} />
              ))}
            </ListGroup>
          </div>
        ))}
      </Card>
    </section>
  )
}

/** One item: the type with its placard; the next due date; the location (in "Needs attention"), quantity and flag. */
function EquipmentRow({ entry, showLocation, selected, onSelect }: { entry: EquipmentEntry; showLocation: boolean; selected: boolean; onSelect: () => void }) {
  const { t, i18n } = useTranslation('ship-equipment')
  const tAll = (key: string, options?: Record<string, unknown>): string => t(key, options ?? {})
  const { item, status } = entry
  const worst = status.worst
  const line = worst ? dueLine(worst.due, worst.status, tAll, (ymd) => formatYmdDisplay(ymd, i18n.language)) : t('line.nothingTracked')
  const quantity = entry.typeTotal
    ? t('list.quantityOf', { count: item.quantity, total: entry.typeTotal.total })
    : item.quantity > 1 || entry.counted
      ? t('list.quantity', { count: item.quantity })
      : null
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect()
    }
  }
  return (
    <li className="list-none" data-testid="equipment-row" data-item-id={item.id} data-status={status.status}>
      <div
        role="button"
        tabIndex={0}
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
        onKeyDown={onKey}
        className={cn(
          'relative flex min-h-18 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-(--duration-1) ease-out',
          selected ? 'bg-selection night:ring-2 night:ring-inset night:ring-selection-edge' : 'hover:bg-state-hover active:bg-state-pressed',
        )}
      >
        <div className="@container/row min-w-0 flex-1">
          <div className="grid grid-cols-1 gap-y-1 @min-[18rem]/row:grid-cols-[minmax(0,1fr)_auto] @min-[18rem]/row:gap-x-3">
            <span className={cn('min-w-0 text-body-lg font-strong break-words', selected ? 'text-accent-text' : 'text-text')}>{entry.label}</span>
            <span className="flex flex-wrap items-start gap-2 @min-[18rem]/row:justify-end @min-[18rem]/row:pt-0.5">
              {/* Items that track no dates (counted lifejackets) carry no placard: the line says so. */}
              {entry.dues.length > 0 ? <DueStatusChip status={status.status} /> : null}
            </span>
            <span className="block text-body text-text @min-[18rem]/row:col-span-2" data-testid="equipment-row-due">
              <Figures text={line} />
            </span>
            {showLocation || quantity || status.flag ? (
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1 @min-[18rem]/row:col-span-2">
                <FactList facts={[showLocation && item.location ? item.location : null, quantity ? <Figures key="q" text={quantity} /> : null]} />
                <FlagTag flag={status.flag} />
              </span>
            ) : null}
          </div>
        </div>
        {selected ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-accent-text" /> : null}
      </div>
    </li>
  )
}
