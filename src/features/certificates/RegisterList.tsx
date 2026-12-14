import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, EmptyState, FilterChipGroup, FilterPill, IconButton, ListGroup, ListItem, PageContainer, SearchField, useToastStore } from '@/design/components'
import { cn } from '@/design/cn'
import { Calendar, Check, CircleAlert, FileText, ICON_SIZES, ICON_STROKE, ListChecks, ListFilter, Plus, Search } from '@/design/icons'
import { categoryLabelKey } from '@/domain/certificatePresets'
import type { Ymd } from '@/domain/types'

import { CATEGORY_ICONS } from './categoryIcons'
import { FilterSheet } from './FilterSheet'
import { EXTENDED_FAB_QUERY, SHORT_WINDOW_QUERY, useFabOnScroll, useMediaQuery } from './layoutHooks'
import {
  DEFAULT_FILTERS,
  HEALTH_FILTERS,
  type ListSection,
  type RegisterEntry,
  type RegisterFilters,
  type StatusFilter,
  WORKFLOW_FILTERS,
  applyFilters,
  listSections,
  sheetFilterCount,
  statusCounts,
} from './model'
import { CertificateStatusChip, ExpiryLine, MaskedNumberLine, WorkflowTag } from './parts'

/** The next-contract result for the entry row: how many fail, and the date they must last until. */
export interface NextContractSummary {
  failing: number
  date: string | null
}

export interface RegisterListProps {
  entries: readonly RegisterEntry[]
  filters: RegisterFilters
  onFiltersChange: (filters: RegisterFilters) => void
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  /** phone: the extended FAB "Add document" (hides on scroll down); panel: a filled button in the list header. */
  layout?: 'phone' | 'panel'
  /** Records failing the next-contract check (they go into "Needs attention"). */
  failingIds?: ReadonlySet<string>
  nextContract?: NextContractSummary | null
  /** A document opened by URL: its row is scrolled into view in the list. */
  revealId?: string | null
  today: Ymd
}

/**
 * The register list: search, one scrolling row of status pills with counts, a Filter pill (renewal
 * progress, category, order in a sheet), then the rows. Most urgent order puts "Needs attention" first
 * and groups the rest by category; Expiry date order is one flat list.
 */
export function RegisterList({ entries, filters, onFiltersChange, selectedId, onSelect, onAdd, layout = 'phone', failingIds, nextContract, revealId = null, today }: RegisterListProps) {
  const { t } = useTranslation('certificates')
  const navigate = useNavigate()
  const short = useMediaQuery(SHORT_WINDOW_QUERY)
  const [sheetOpen, setSheetOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const phone = layout === 'phone'
  const scrolledFab = useFabOnScroll(rootRef, phone && entries.length > 0)
  // The extended FAB (about 205 dp) needs a window of 400 dp or more to clear the placards, which start at
  // the row's left edge; narrower phones use the 56 dp icon FAB from the start.
  const roomForExtended = useMediaQuery(EXTENDED_FAB_QUERY)
  const fab = scrolledFab === 'extended' && !roomForExtended ? 'icon' : scrolledFab
  // A snackbar sits where the FAB is (16 above the bar): the FAB steps aside while one shows.
  const toastShowing = useToastStore((s) => s.toasts.length > 0)

  // A document opened by URL (or from the next-contract check) is scrolled into view in the list.
  useEffect(() => {
    if (!revealId) return
    const rows = rootRef.current?.querySelectorAll<HTMLElement>('[data-cert-id]') ?? []
    const row = Array.from(rows).find((node) => node.dataset.certId === revealId)
    row?.scrollIntoView?.({ block: 'nearest' })
  }, [revealId])

  if (entries.length === 0) {
    return (
      <div className="relative flex min-h-full flex-col" data-testid="cert-list">
        <PageContainer variant="dashboard" className="flex flex-1 flex-col justify-center">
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
        </PageContainer>
      </div>
    )
  }

  const shown = applyFilters(entries, filters)
  const sections = listSections(shown, filters.sort, failingIds)
  const sCounts = statusCounts(entries, filters)
  const health = filters.statuses.filter((s) => (HEALTH_FILTERS as readonly string[]).includes(s))
  const workflow = filters.statuses.filter((s) => (WORKFLOW_FILTERS as readonly string[]).includes(s))
  // Short windows keep only the chosen status pills on screen (so a filter is never hidden); the rest are in the sheet.
  const statusValues = HEALTH_FILTERS.filter((s) => (short ? health.includes(s) : s !== 'no_date' || sCounts[s] > 0 || health.includes(s)))
  const sheetCount = sheetFilterCount(filters) + (short ? health.length : 0)

  const search = (
    <SearchField
      label={t('list.searchLabel')}
      placeholder={short ? t('list.searchPlaceholderShort') : t('list.searchPlaceholder')}
      value={filters.query}
      onChange={(query) => onFiltersChange({ ...filters, query })}
      resultCount={shown.length}
      formatResultCount={(count) => t('list.resultCount', { count })}
      slashShortcut
      containerClassName="min-w-0 flex-1"
      data-testid="cert-search"
    />
  )
  const filterPill = (
    <FilterPill
      label={t('list.filter')}
      icon={ListFilter}
      selected={false}
      count={sheetCount > 0 ? sheetCount : undefined}
      aria-haspopup="dialog"
      aria-label={sheetCount > 0 ? t('list.filterActive', { count: sheetCount }) : t('list.filter')}
      onClick={() => setSheetOpen(true)}
      className="shrink-0"
      data-testid="cert-filter-open"
    />
  )
  const statusRow =
    statusValues.length > 0 ? (
      <FilterChipGroup<StatusFilter>
        multiple
        layout="scroll"
        label={t('list.statusFilterLabel')}
        options={statusValues.map((s) => ({ value: s, label: t(`filters.${s}`), count: sCounts[s] }))}
        value={health}
        onChange={(next) => onFiltersChange({ ...filters, statuses: [...next, ...workflow] })}
        testId="cert-status-filter"
        className="min-w-0 flex-1"
      />
    ) : null

  const nextContractRow = <NextContractRow summary={nextContract ?? null} onOpen={() => void navigate('/me/certificates/next-contract')} />
  const fabHidden = fab === 'hidden' || toastShowing

  return (
    <div ref={rootRef} className="relative flex min-h-full flex-col" data-testid="cert-list" data-short={short || undefined}>
      {/* Phone: the list ends 88 dp above the bottom bar (the 56 dp FAB, its 16 dp offset and 16 dp of air),
          so the last row scrolls clear of the FAB. */}
      <PageContainer variant="dashboard" className={cn('flex flex-col gap-3', phone && 'pb-22')}>
        {phone || short ? null : (
          // The list header on tablets: the one filled Add (the app bar already names the screen).
          <div className="flex">
            <Button variant="primary" leadingIcon={Plus} onClick={onAdd} data-testid="cert-add">
              {t('list.add')}
            </Button>
          </div>
        )}
        {short ? (
          // Short windows (phone landscape): one line holds search, Filter and, beside a list panel, Add.
          <div className="flex items-center gap-2">
            {search}
            {filterPill}
            {phone ? null : <IconButton icon={Plus} variant="filled" label={t('list.add')} onClick={onAdd} className="shrink-0" data-testid="cert-add" />}
          </div>
        ) : (
          search
        )}
        {short ? (
          statusRow
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            {filterPill}
            {statusRow}
          </div>
        )}
        {short ? null : nextContractRow}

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
          <div className="mt-1 flex flex-col gap-5" data-testid="cert-groups">
            {sections.map((section) => (
              <Section key={section.key} section={section} selectedId={selectedId} onSelect={onSelect} today={today} chipInline={phone} />
            ))}
          </div>
        )}
        {short ? <div className="mt-2">{nextContractRow}</div> : null}
      </PageContainer>

      {phone ? (
        // The register's Add on phone: 16 above the bottom bar. Extended at the top of the list, an icon FAB
        // once scrolled, hidden while the list scrolls down. Rows put their status beside the date on phone
        // (left), so the FAB at rest never covers a status placard (final review #6).
        <div
          className={cn(
            'fixed right-[calc(var(--spacing)*4+var(--safe-right))] bottom-[calc(var(--spacing)*20+var(--safe-bottom))] z-30 transition-[translate,opacity] duration-(--duration-2) ease-out motion-reduce:transition-none',
            fabHidden && 'pointer-events-none translate-y-[calc(100%+var(--spacing)*24)] opacity-0',
          )}
          aria-hidden={fabHidden || undefined}
          data-fab={fabHidden ? 'hidden' : fab}
        >
          {fab === 'icon' ? (
            <IconButton icon={Plus} variant="filled" size="lg" label={t('list.add')} onClick={onAdd} tabIndex={fabHidden ? -1 : undefined} className="rounded-fab" data-testid="cert-add" />
          ) : (
            <Button variant="primary" size="lg" leadingIcon={Plus} onClick={onAdd} tabIndex={fabHidden ? -1 : undefined} className="rounded-fab" data-testid="cert-add">
              {t('list.add')}
            </Button>
          )}
        </div>
      ) : null}

      <FilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)} entries={entries} filters={filters} onChange={onFiltersChange} withStatus={short} />
    </div>
  )
}

function Section({ section, selectedId, onSelect, today, chipInline }: { section: ListSection; selectedId: string | null; onSelect: (id: string) => void; today: Ymd; chipInline: boolean }) {
  const { t } = useTranslation('certificates')
  const Icon = section.key === 'attention' ? CircleAlert : section.key === 'all' ? Calendar : CATEGORY_ICONS[section.key]
  const title = section.key === 'attention' ? t('list.attention') : section.key === 'all' ? t('list.byExpiry') : t(categoryLabelKey(section.key))
  const headingId = `cert-group-${section.key}-title`
  return (
    <section aria-labelledby={headingId} data-testid={`cert-group-${section.key}`}>
      <h2 id={headingId} className={cn('mb-2 flex items-center gap-2 text-label font-strong', section.key === 'attention' ? 'text-text' : 'text-text-muted')}>
        <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
        <span>{title}</span>
        <span className="numerals font-figure">{section.entries.length}</span>
      </h2>
      <ListGroup label={title} inset={false}>
        {section.entries.map((entry) => (
          <CertificateRow key={entry.cert.id} entry={entry} selected={entry.cert.id === selectedId} onSelect={() => onSelect(entry.cert.id)} today={today} chipInline={chipInline} />
        ))}
      </ListGroup>
    </section>
  )
}

/**
 * One document: the title; the status placard (sm); "Expires 13 Aug 2027" (mono date); "No. •••• 000A"
 * small and muted, with the workflow tag. Beside a detail panel the placard sits on the right of the title
 * (wrapping under it when the row is narrow). On phone (`chipInline`) it leads the date line on the left,
 * so the FAB in the bottom-right corner never covers a status.
 */
function CertificateRow({ entry, selected, onSelect, today, chipInline }: { entry: RegisterEntry; selected: boolean; onSelect: () => void; today: Ymd; chipInline: boolean }) {
  const c = entry.cert
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect()
    }
  }
  const title = <span className={cn('min-w-0 text-body-lg font-strong break-words', selected ? 'text-accent-text' : 'text-text')}>{entry.label}</span>
  const expiry = (
    <span className="block text-body text-text" data-testid="cert-row-expiry">
      <ExpiryLine cert={c} today={today} />
    </span>
  )
  const meta =
    c.number || c.workflow !== 'none' ? (
      <span className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', !chipInline && '@min-[20rem]/row:col-span-2')}>
        {c.number ? (
          <span className="text-label text-text-muted" data-testid="cert-row-number">
            <MaskedNumberLine number={c.number} />
          </span>
        ) : null}
        <WorkflowTag workflow={c.workflow} size="sm" />
      </span>
    ) : null
  return (
    <li className="list-none" data-testid="cert-row" data-cert-id={c.id}>
      <div
        role="button"
        tabIndex={0}
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
        onKeyDown={onKey}
        className={cn(
          // relative: the visually hidden number text is positioned inside the row, never against the page.
          'relative flex min-h-18 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-(--duration-1) ease-out',
          selected ? 'bg-selection night:ring-2 night:ring-inset night:ring-selection-edge' : 'hover:bg-state-hover active:bg-state-pressed',
        )}
      >
        <div className="@container/row min-w-0 flex-1">
          {chipInline ? (
            <div className="flex flex-col gap-y-1">
              {title}
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <CertificateStatusChip entry={entry} size="sm" />
                {expiry}
              </span>
              {meta}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-y-1 @min-[20rem]/row:grid-cols-[minmax(0,1fr)_auto] @min-[20rem]/row:gap-x-3">
              {title}
              <span className="flex items-start @min-[20rem]/row:justify-end @min-[20rem]/row:pt-0.5">
                <CertificateStatusChip entry={entry} size="sm" />
              </span>
              <span className="@min-[20rem]/row:col-span-2">{expiry}</span>
              {meta}
            </div>
          )}
        </div>
        {selected ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-accent-text" /> : null}
      </div>
    </li>
  )
}

/** The entry to the next-contract check, with its result in one line: a one-row ListGroup (kit surface). */
function NextContractRow({ summary, onOpen }: { summary: NextContractSummary | null; onOpen: () => void }) {
  const { t } = useTranslation('certificates')
  const line = !summary || !summary.date ? t('list.nextContractNoDate') : summary.failing === 0 ? t('list.nextContractOk', { date: summary.date }) : t('list.nextContractFail', { count: summary.failing, date: summary.date })
  return (
    <ListGroup label={t('list.nextContractLink')}>
      <ListItem leadingIcon={ListChecks} title={t('list.nextContractLink')} supporting={line} chevron onSelect={onOpen} data-testid="cert-next-contract-link" />
    </ListGroup>
  )
}
