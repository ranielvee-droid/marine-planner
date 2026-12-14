import { useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, EmptyState, Figures, InlineNotice, ListGroup, PageContainer, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { formatYmdDisplay } from '@/design/dates'
import { Calendar, Check, CircleAlert, ICON_SIZES, ICON_STROKE, Plus, ShieldCheck } from '@/design/icons'
import type { Ymd } from '@/domain/types'

import { FAB_CLEARANCE, RegisterFab } from '../register/RegisterFab'
import { type ShipCertEntry, groupEntries, statusChip, windowLine } from './model'

export interface CertListProps {
  entries: ShipCertEntry[]
  layout: 'phone' | 'panel'
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  today: Ymd
  language: string
}

/**
 * The ship certificates list: "Needs attention" first (expired, expiring, a survey window open or
 * missed), then every other certificate, soonest expiry first. Each row: the name with its status
 * placard, "Expires 02 Jan 2027", and the survey window as neutral text (never a second status colour).
 */
export function CertList({ entries, layout, selectedId, onSelect, onAdd, today, language }: CertListProps) {
  const { t } = useTranslation('ship-checks')
  const rootRef = useRef<HTMLDivElement>(null)
  const phone = layout === 'phone'
  if (entries.length === 0) {
    // The one primary of the empty state, the same in every register.
    return (
      <PageContainer variant="dashboard" data-testid="ship-certs-empty">
        <EmptyState
          icon={ShieldCheck}
          title={t('certs.list.emptyTitle')}
          body={t('certs.list.emptyBody')}
          action={
            <span data-testid="ship-certs-empty-add">
              <Button variant="primary" size="lg" leadingIcon={Plus} onClick={onAdd} data-testid="ship-cert-add">
                {t('certs.list.add')}
              </Button>
            </span>
          }
        />
      </PageContainer>
    )
  }
  const { attention, rest } = groupEntries(entries)
  return (
    <div ref={rootRef} className="relative flex min-h-full flex-col" data-testid="ship-certs-list">
      <PageContainer variant="dashboard" className={cn('flex flex-col gap-4', phone && FAB_CLEARANCE)}>
        {/* The register's add grammar: a filled button in the list header beside a detail; the FAB on phone. */}
        {phone ? null : (
          <div className="flex">
            <Button variant="primary" leadingIcon={Plus} onClick={onAdd} data-testid="ship-cert-add">
              {t('certs.list.add')}
            </Button>
          </div>
        )}
        <div className="flex flex-col gap-5" data-testid="ship-cert-groups">
          {attention.length > 0 ? (
            <Group id="attention" title={t('certs.list.attention')} entries={attention} selectedId={selectedId} onSelect={onSelect} today={today} language={language} chipInline={phone} />
          ) : null}
          {rest.length > 0 ? <Group id="all" title={attention.length > 0 ? t('certs.list.others') : t('certs.list.all')} entries={rest} selectedId={selectedId} onSelect={onSelect} today={today} language={language} chipInline={phone} /> : null}
        </div>
        {attention.length === 0 ? (
          <InlineNotice kind="success" compact data-testid="ship-certs-all-clear">
            {t('certs.list.allClear')}
          </InlineNotice>
        ) : null}
      </PageContainer>
      {phone ? <RegisterFab anchor={rootRef} enabled label={t('certs.list.add')} onAdd={onAdd} testId="ship-cert-add" /> : null}
    </div>
  )
}

function Group({ id, title, entries, selectedId, onSelect, today, language, chipInline }: { id: 'attention' | 'all'; title: string; entries: ShipCertEntry[]; selectedId: string | null; onSelect: (id: string) => void; today: Ymd; language: string; chipInline: boolean }) {
  const Icon = id === 'attention' ? CircleAlert : Calendar
  const headingId = `ship-cert-group-${id}-title`
  return (
    <section aria-labelledby={headingId} data-testid={`ship-cert-group-${id}`}>
      <h2 id={headingId} className={cn('mb-2 flex items-center gap-2 text-label font-strong', id === 'attention' ? 'text-text' : 'text-text-muted')}>
        <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
        <span>{title}</span>
        <span className="numerals font-figure">{entries.length}</span>
      </h2>
      <ListGroup label={title} inset={false}>
        {entries.map((entry) => (
          <CertRow key={entry.cert.id} entry={entry} selected={entry.cert.id === selectedId} onSelect={() => onSelect(entry.cert.id)} today={today} language={language} chipInline={chipInline} />
        ))}
      </ListGroup>
    </section>
  )
}

/** On phone (`chipInline`) the placard leads the expiry line on the left, clear of the FAB (as in Documents). */
function CertRow({ entry, selected, onSelect, today, language, chipInline }: { entry: ShipCertEntry; selected: boolean; onSelect: () => void; today: Ymd; language: string; chipInline: boolean }) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const T = (k: string, o?: Record<string, unknown>) => tAll(k, o ?? {})
  const chip = statusChip(entry.status, T)
  const c = entry.cert
  const date = (ymd: string) => formatYmdDisplay(ymd, language)
  // "No expiry" is already the placard's word: no second line repeating it.
  const expiry = c.noExpiry ? null : c.expiryDate ? (
    <DateLine text={t(c.expiryDate < today ? 'certs.list.expired' : 'certs.list.expires', { date: SLOT })} date={date(c.expiryDate)} />
  ) : (
    t('certs.list.noDate')
  )
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect()
    }
  }
  const title = <span className={cn('min-w-0 text-body-lg font-strong break-words', selected ? 'text-accent-text' : 'text-text')}>{entry.label}</span>
  const placard = <StatusChip kind={chip.kind} label={chip.label} size="sm" data-testid="ship-cert-status" />
  const expiryLine = expiry ? (
    <span className="block text-body text-text" data-testid="ship-cert-row-expiry">
      {expiry}
    </span>
  ) : null
  const windowRow = entry.window ? (
    <span className="flex items-start gap-1.5 text-label text-text-muted" data-testid="ship-cert-row-window" data-window={entry.window.status}>
      <Calendar aria-hidden size={16} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0" />
      <WindowText line={windowLine(entry.window)} language={language} />
    </span>
  ) : null
  return (
    <li className="list-none" data-testid="ship-cert-row" data-cert-id={c.id}>
      <div
        role="button"
        tabIndex={0}
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
        onKeyDown={onKey}
        className={cn(
          'relative flex min-h-18 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors duration-(--duration-1) ease-out',
          selected ? 'bg-selection night:ring-2 night:ring-selection-edge night:ring-inset' : 'hover:bg-state-hover active:bg-state-pressed',
        )}
      >
        <div className="@container/row min-w-0 flex-1">
          {chipInline ? (
            <div className="flex flex-col gap-y-1">
              {title}
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {placard}
                {expiryLine}
              </span>
              {windowRow}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-y-1 @min-[20rem]/row:grid-cols-[minmax(0,1fr)_auto] @min-[20rem]/row:gap-x-3">
              {title}
              <span className="flex items-start @min-[20rem]/row:justify-end @min-[20rem]/row:pt-0.5">{placard}</span>
              {expiryLine ? <span className="@min-[20rem]/row:col-span-2">{expiryLine}</span> : null}
              {windowRow ? <span className="@min-[20rem]/row:col-span-2">{windowRow}</span> : null}
            </div>
          )}
        </div>
        {selected ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-accent-text" /> : null}
      </div>
    </li>
  )
}

/** The survey window line of a row, with its date in the numeral face. */
export function WindowText({ line, language }: { line: { key: string; date: Ymd }; language: string }) {
  const { t } = useTranslation()
  return <DateLine text={t(line.key, { date: SLOT })} date={formatYmdDisplay(line.date, language)} />
}

const SLOT = '\u241F'

/**
 * A translated line with one date in it: only the date's figures take the numeral face (the month word
 * stays in the UI face, mono rule), and the date never breaks.
 */
export function DateLine({ text, date }: { text: string; date: string }) {
  const [before, after = ''] = text.split(SLOT)
  return (
    <span>
      {before}
      <Figures text={date} className="whitespace-nowrap" />
      {after}
    </span>
  )
}
