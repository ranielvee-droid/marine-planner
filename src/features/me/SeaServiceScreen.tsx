import { Fragment, useCallback, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useRepos, useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { SeaServiceEntryPatch } from '@/data/repositories'
import {
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Figures,
  InlineNotice,
  ListGroup,
  ListItem,
  Numeral,
  ProgressBar,
  SectionHeader,
  StatusChip,
  Tag,
  TAG_ICONS,
  toast,
} from '@/design/components'
import { cn } from '@/design/cn'
import { formatYmdDisplay } from '@/design/dates'
import { Check, Gauge, History, Pencil, Plus, Ship as ShipIcon } from '@/design/icons'
import { seaServiceDatesError, type SeaServiceRecord, type SeaServiceTotals } from '@/domain/seaService'
import type { SeaServiceEntry } from '@/domain/types'

import { formatServiceDuration, formatWhole, serviceView } from './contract'
import { readMeasure, readOptional, readRequired, showNumber } from './fields'
import { RecordSheet, type RecordField } from './RecordSheet'
import { TargetSheet } from './TargetSheet'
import { ConfirmDelete, NoProfile, SectionIntro, SectionPage } from './ui'
import { nextSheetKey, upsertById, useMe } from './useMeData'
import { useLazyRecord } from './useSaveStatus'

type EntryKey = 'vesselName' | 'vesselType' | 'grt' | 'kw' | 'rank' | 'signOnDate' | 'signOffDate' | 'notes'

/**
 * Sea service (`/me/sea-service`): totals (and by rank) as Readouts, time toward the owner's target
 * (no default: "Set your target" until entered), overlap warnings, and every period, contracts from
 * the Ship tab and entries added by hand, newest first. Days count sign-on and sign-off days.
 */
export default function SeaServiceScreen() {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const db = useDb()
  const repos = useRepos()
  const { settings } = useSettings()
  const { data, patch, today, language, autosaveDelay } = useMe()
  const [editing, setEditing] = useState<{ id: string | null; key: number } | null>(null)
  const [deleting, setDeleting] = useState<SeaServiceEntry | null>(null)
  const [targetOpen, setTargetOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const person = data.person

  const onSaved = useCallback((entry: SeaServiceEntry) => patch((d) => ({ ...d, entries: upsertById(d.entries, entry) })), [patch])

  if (!person) {
    return (
      <SectionPage testId="me-sea-service">
        <NoProfile onStart={() => void navigate('/onboarding')} />
      </SectionPage>
    )
  }

  const { records, totals } = serviceView(data, today, settings.seaService)
  const overlapKeys = new Set(totals.overlaps.flatMap((o) => [o.a, o.b]))
  const byKey = new Map(records.map((r) => [r.key, r]))
  const editingRecord = editing?.id ? (data.entries.find((e) => e.id === editing.id) ?? null) : null

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return
    setBusy(true)
    try {
      await repos.seaServiceEntries.delete(db, deleting.id)
      patch((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== deleting.id) }))
      setDeleting(null)
      void haptics.success()
      toast({ message: t('service.deleted'), kind: 'success' })
    } catch (err) {
      reportError(err, { source: 'me.seaService' })
      void haptics.error()
      toast({ message: t('delete.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const openRecord = (record: SeaServiceRecord): void => {
    if (record.source === 'manual') {
      setEditing({ id: record.sourceId, key: nextSheetKey() })
      return
    }
    const shipId = data.assignments.find((a) => a.id === record.sourceId)?.shipId
    void navigate(shipId ? `/ship/${shipId}` : '/ship')
  }

  const numberFormat = (n: number): string => formatWhole(n, language)
  const vesselName = (key: string): string => byKey.get(key)?.vesselName || t('service.unknownShip')

  return (
    <SectionPage testId="me-sea-service" className="@container">
      <SectionIntro description={t('service.description')} />
      <div className="grid grid-cols-1 items-start gap-4 @min-[720px]:grid-cols-2 medium:gap-5">
        <TotalsCard totals={totals} periods={records.length} />
        <TargetCard totals={totals} onEdit={() => setTargetOpen(true)} />
      </div>

      {totals.overlaps.length > 0 ? (
        <InlineNotice kind="caution" title={t('service.overlapTitle')} data-testid="me-service-overlaps">
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {totals.overlaps.map((o) => (
              <li key={`${o.a}-${o.b}`}>
                {t('service.overlapLine', {
                  a: vesselName(o.a),
                  b: vesselName(o.b),
                  count: o.days,
                  from: formatYmdDisplay(o.from, language),
                  to: formatYmdDisplay(o.to, language),
                })}
              </li>
            ))}
          </ul>
          <p className="mt-1">{t('service.overlapBody')}</p>
        </InlineNotice>
      ) : null}

      {totals.byRank.length > 0 ? <RankCard totals={totals} /> : null}

      <section aria-labelledby="me-periods-title" className="flex flex-col">
        <SectionHeader
          title={<span id="me-periods-title">{t('service.periods')}</span>}
          action={
            <Button variant="tonal" leadingIcon={Plus} onClick={() => setEditing({ id: null, key: nextSheetKey() })} data-testid="me-service-add">
              {t('service.add')}
            </Button>
          }
        />
        {records.length === 0 ? (
          <Card>
            <EmptyState
              className="py-4"
              icon={ShipIcon}
              title={t('service.emptyTitle')}
              body={t('service.emptyBodyFull')}
              action={
                <Button variant="tonal" leadingIcon={ShipIcon} onClick={() => void navigate('/ship')}>
                  {t('service.emptyAction')}
                </Button>
              }
            />
          </Card>
        ) : (
          <ListGroup label={t('service.periods')} data-testid="me-service-list">
            {records.map((r) => (
              <PeriodRow key={r.key} record={r} overlaps={overlapKeys.has(r.key)} language={language} numberFormat={numberFormat} onOpen={() => openRecord(r)} />
            ))}
          </ListGroup>
        )}
      </section>

      {editing ? (
        <EntrySheet
          key={editing.key}
          personId={person.id}
          record={editingRecord}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
          onDelete={editingRecord ? () => (setEditing(null), setDeleting(editingRecord)) : undefined}
          today={today}
          delay={autosaveDelay}
        />
      ) : null}
      <TargetSheet open={targetOpen} onClose={() => setTargetOpen(false)} delay={autosaveDelay} />
      <ConfirmDelete
        open={deleting !== null}
        title={t('service.deleteTitle', { name: deleting?.vesselName || t('service.unknownShip') })}
        body={t('service.deleteBody')}
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </SectionPage>
  )
}

/** "1 y 3 mo 12 d" (the one duration rule, shared with the CV): figures mono, units in the UI face. */
function YearsMonthsDays({ days, testId, className }: { days: number; testId?: string; className?: string }) {
  const { t } = useTranslation('me')
  const text = formatServiceDuration(days, { years: t('units.years'), months: t('units.months'), days: t('units.days') })
  return <Figures text={text} className={cn('whitespace-nowrap', className)} data-testid={testId} />
}

function TotalsCard({ totals, periods }: { totals: SeaServiceTotals; periods: number }) {
  const { t } = useTranslation('me')
  return (
    <Card as="section" aria-labelledby="me-total-title" className="flex flex-col" data-testid="me-service-readout">
      <h2 id="me-total-title" className="text-label font-strong text-text-muted">
        {t('service.total')}
      </h2>
      <Numeral data-testid="me-service-total" size="xl" value={totals.totalDays} qualifier={t('service.totalUnit')} className="mt-1" />
      <YearsMonthsDays days={totals.totalDays} testId="me-service-split" className="text-body-lg text-text" />
      <div aria-hidden className="my-2 h-px bg-divider" />
      <p className="text-caption text-text-muted">{t('service.periodsMeta', { count: periods })}</p>
    </Card>
  )
}

function TargetCard({ totals, onEdit }: { totals: SeaServiceTotals; onEdit: () => void }) {
  const { t } = useTranslation('me')
  const target = totals.target
  if (!target) {
    return (
      <Card as="section" aria-labelledby="me-target-title" className="flex flex-col gap-3" data-testid="me-target-unset">
        <CardHeader>
          <CardTitle id="me-target-title" as="h2">
            {t('target.title')}
          </CardTitle>
          <CardDescription>{t('target.unsetBody')}</CardDescription>
        </CardHeader>
        <p className="text-body text-text">
          <Trans t={t} i18nKey="target.countedSoFar" count={totals.countingDays} values={{ count: totals.countingDays }} components={{ n: <span className="numerals text-numeral-fg" /> }} />
        </p>
        <div className="mt-auto">
          <Button variant="tonal" leadingIcon={Gauge} onClick={onEdit} data-testid="me-target-set">
            {t('target.set')}
          </Button>
        </div>
      </Card>
    )
  }
  return (
    <Card as="section" aria-labelledby="me-target-title" className="flex flex-col gap-3" data-testid="me-target">
      <CardHeader trailing={target.reached ? <StatusChip kind="ok" label={t('target.reached')} /> : undefined}>
        <CardTitle id="me-target-title" as="h2">
          {t('target.title')}
        </CardTitle>
        <CardDescription>{t('target.setBody', { count: target.targetMonths })}</CardDescription>
      </CardHeader>
      <div className="flex flex-col">
        <span className="text-label font-strong text-text-muted">{t('target.remaining')}</span>
        <Numeral data-testid="me-target-remaining" size="l" value={target.remainingDays} qualifier={t('service.totalUnit')} />
      </div>
      <ProgressBar
        label={t('target.progress')}
        value={target.countedDays}
        max={Math.max(1, target.targetDays)}
        tone={target.reached ? 'ok' : 'accent'}
        valueText={t('target.progressValue', { counted: target.countedDays, total: Math.round(target.targetDays) })}
      />
      <div className="mt-auto -mx-2">
        <Button variant="ghost" leadingIcon={Pencil} onClick={onEdit} data-testid="me-target-edit">
          {t('target.edit')}
        </Button>
      </div>
    </Card>
  )
}

function RankCard({ totals }: { totals: SeaServiceTotals }) {
  const { t } = useTranslation('me')
  return (
    <section aria-labelledby="me-rank-title" className="flex flex-col">
      <SectionHeader title={<span id="me-rank-title">{t('service.byRank')}</span>} />
      <ListGroup label={t('service.byRank')} data-testid="me-service-ranks">
        {totals.byRank.map((r) => (
          <ListItem
            key={r.rank || '-'}
            title={r.rank || t('service.noRank')}
            supporting={
              <span className="flex flex-col items-start gap-1">
                <YearsMonthsDays days={r.days} />
                {r.countsTowardTarget ? <Tag icon={Check} size="sm" label={t('target.counts')} /> : null}
              </span>
            }
            trailing={<Numeral size="m" value={r.days} qualifier={t('units.days')} />}
            data-testid="me-rank-row"
          />
        ))}
      </ListGroup>
    </section>
  )
}

function PeriodRow({
  record: r,
  overlaps,
  language,
  numberFormat,
  onOpen,
}: {
  record: SeaServiceRecord
  overlaps: boolean
  language: string
  numberFormat: (n: number) => string
  onOpen: () => void
}) {
  const { t } = useTranslation('me')
  const from = r.signOnDate ? formatYmdDisplay(r.signOnDate, language) : t('notSet')
  const to = r.signOffDate ? formatYmdDisplay(r.signOffDate, language) : r.isCurrent ? t('service.now') : t('notSet')
  // "32,000 GRT · 9,000 kW": grouped figures (mono) before their units (UI face); a measure never breaks.
  const measures = [r.grt !== null ? `${numberFormat(r.grt)} ${t('service.grt')}` : null, r.kw !== null ? `${numberFormat(r.kw)} ${t('service.kwUnit')}` : null].filter((m): m is string => m !== null)
  return (
    <ListItem
      leadingIcon={r.source === 'assignment' ? ShipIcon : History}
      title={r.vesselName || t('service.unknownShip')}
      supporting={
        <span className="flex flex-col gap-0.5">
          <span>
            {r.rank || t('service.noRank')}
            {r.vesselType ? ` · ${r.vesselType}` : ''}
          </span>
          {measures.length > 0 ? (
            <span data-testid="me-period-measures">
              {measures.map((m, i) => (
                <Fragment key={m}>
                  {i > 0 ? ' · ' : null}
                  <Figures text={m} className="whitespace-nowrap" />
                </Fragment>
              ))}
            </span>
          ) : null}
          <span>
            <span className="numerals whitespace-nowrap">{from}</span> {t('service.rangeTo')}{' '}
            {r.signOffDate ? <span className="numerals whitespace-nowrap">{to}</span> : to}
          </span>
          <span>{r.source === 'assignment' ? t('service.fromShip') : t('service.manual')}</span>
        </span>
      }
      trailing={
        <span className="flex flex-col items-end gap-1">
          {r.days === null ? (
            <span className="text-label text-text-muted">{t('service.unknownLength')}</span>
          ) : r.days === 0 ? (
            <span className="text-label text-text-muted">{t('service.notStarted')}</span>
          ) : (
            <Numeral size="body" value={r.days} qualifier={t('units.days')} />
          )}
          {r.isCurrent ? <Tag icon={TAG_ICONS.current} size="sm" label={t('service.current')} data-testid="current-badge" /> : null}
          {overlaps ? <StatusChip kind="due" size="sm" label={t('service.overlapShort')} /> : null}
        </span>
      }
      chevron
      onSelect={onOpen}
      data-testid={`me-period-${r.source}`}
    />
  )
}

function EntrySheet({
  personId,
  record,
  onClose,
  onSaved,
  onDelete,
  today,
  delay,
}: {
  personId: string
  record: SeaServiceEntry | null
  onClose: () => void
  onSaved: (entry: SeaServiceEntry) => void
  onDelete?: () => void
  today: string
  delay?: number
}) {
  const { t } = useTranslation('me')
  const db = useDb()
  const repos = useRepos()
  const create = useCallback((p: SeaServiceEntryPatch) => repos.seaServiceEntries.create(db, { personId, ...p }), [db, repos, personId])
  const update = useCallback((id: string, p: SeaServiceEntryPatch) => repos.seaServiceEntries.update(db, id, p), [db, repos])
  const save = useLazyRecord<SeaServiceEntry, SeaServiceEntryPatch>({ record, create, update, onSaved })

  const fields: RecordField<EntryKey>[] = [
    { key: 'vesselName', label: t('entry.vessel'), required: true, parse: readRequired(200) },
    { key: 'vesselType', label: t('entry.type'), placeholder: t('entry.typePlaceholder'), parse: readOptional(100) },
    { key: 'grt', label: t('entry.grt'), parse: readMeasure(1_000_000), show: (v) => showNumber(typeof v === 'number' ? v : null), inputMode: 'decimal', numeric: true },
    { key: 'kw', label: t('entry.kw'), parse: readMeasure(1_000_000), show: (v) => showNumber(typeof v === 'number' ? v : null), inputMode: 'decimal', numeric: true, unit: t('service.kwUnit') },
    { key: 'rank', label: t('entry.rank'), required: true, placeholder: t('profile.rankPlaceholder'), parse: readRequired(100) },
    { kind: 'date', key: 'signOnDate', label: t('entry.signOn'), required: true },
    {
      kind: 'date',
      key: 'signOffDate',
      label: t('entry.signOff'),
      required: true,
      hint: t('entry.inclusive'),
      error: (v) => {
        const problem = seaServiceDatesError(typeof v.signOnDate === 'string' ? v.signOnDate : null, typeof v.signOffDate === 'string' ? v.signOffDate : null, today)
        return problem === 'reversed' ? t('entry.reversed') : problem === 'future' ? t('entry.future') : undefined
      },
    },
    { key: 'notes', label: t('entry.notes'), parse: readOptional(4000) },
  ]

  return (
    <RecordSheet<EntryKey>
      open
      onClose={onClose}
      title={record ? t('entry.editTitle') : t('entry.addTitle')}
      description={t('sheet.autosaves')}
      fields={fields}
      values={record ?? {}}
      save={(p) => save(p as SeaServiceEntryPatch)}
      extraAction={
        onDelete ? (
          <Button variant="danger-ghost" onClick={onDelete}>
            {t('delete.action')}
          </Button>
        ) : undefined
      }
      today={today}
      delay={delay}
      source="me.seaService"
      testId="me-entry-sheet"
    />
  )
}
