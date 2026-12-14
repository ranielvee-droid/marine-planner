import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { loadDefaultChecklistTemplates } from '@/data/repositories'
import { Button, EmptyState, FactList, InlineNotice, ListGroup, ListItem, PageContainer, SectionHeader, StatusChip, Tag, toast } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { CHECKLIST_VERIFY_NOTE_KEY, DEFAULT_CHECKLIST_KEYS } from '@/domain/checklistTemplates'
import { checklistProgress } from '@/domain/checklistRun'
import { CircleDashed, ClipboardList, History, ListChecks } from '@/design/icons'

import { type ChecklistEntry, dueChip, runLabel } from './model'
import { useShipClock } from './useShipContext'

export interface ChecklistListProps {
  shipId: string
  /** Due first (`sortByDue`). */
  entries: ChecklistEntry[]
  layout: 'phone' | 'panel'
  /** Tablet: the template id open beside the list, or 'records'. */
  selectedId: string | null
  onOpen: (templateId: string) => void
  onOpenRecords: () => void
  onRun: (templateId: string) => void
  /** After the defaults were loaded. */
  onLoaded: () => void
}

/**
 * The list panel: the checklist due first with its run button on top (frequency of use, F20), every
 * checklist in one raised list with its next due as a placard, then the records. A ship without any
 * checklist gets one empty state: "Load the default checklists".
 */
export function ChecklistList({ shipId, entries, layout, selectedId, onOpen, onOpenRecords, onRun, onLoaded }: ChecklistListProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const db = useDb()
  const [loading, setLoading] = useState(false)
  const loadDefaults = async (): Promise<void> => {
    setLoading(true)
    try {
      const result = await loadDefaultChecklistTemplates(db, shipId, { t: (k) => tAll(k) })
      void haptics.success()
      toast({ message: t('list.defaultsLoaded', { count: result.created.length }), kind: 'success' })
      onLoaded()
    } catch (err) {
      reportError(err, { source: 'checklists.loadDefaults' })
      void haptics.error()
      toast({ message: t('list.defaultsFailed'), kind: 'error' })
    } finally {
      setLoading(false)
    }
  }

  if (entries.length === 0) {
    return (
      <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="checklists-empty">
        <EmptyState
          icon={ClipboardList}
          title={t('list.emptyTitle')}
          body={t('list.emptyBody')}
          action={
            <Button variant="tonal" leadingIcon={ListChecks} loading={loading} onClick={() => void loadDefaults()} data-testid="checklists-load-defaults">
              {t('list.loadDefaults')}
            </Button>
          }
        />
        <InlineNotice kind="caution" compact className="mx-auto max-w-[44ch]">
          {tAll(CHECKLIST_VERIFY_NOTE_KEY)}
        </InlineNotice>
      </PageContainer>
    )
  }

  const first = entries[0] as ChecklistEntry
  const missingDefaults = DEFAULT_CHECKLIST_KEYS.filter((key) => !entries.some((e) => e.template.presetKey === key)).length
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="checklists-list">
      <NextUp entry={first} primary={layout === 'phone'} onRun={() => onRun(first.template.id)} />

      <section aria-labelledby="checklists-all-title">
        <SectionHeader as="h2" id="checklists-all-title" title={t('list.title')} />
        <ListGroup label={t('list.title')} data-testid="checklists-rows">
          {entries.map((entry) => (
            <ChecklistRow key={entry.template.id} entry={entry} selected={selectedId === entry.template.id} onSelect={() => onOpen(entry.template.id)} />
          ))}
        </ListGroup>
      </section>

      <ListGroup label={t('records.title')}>
        <ListItem
          leadingIcon={History}
          title={t('records.title')}
          supporting={t('records.rowHint')}
          chevron={selectedId !== 'records'}
          selected={selectedId === 'records'}
          onSelect={onOpenRecords}
          data-testid="checklists-records-link"
        />
      </ListGroup>

      <div className="flex flex-col items-start gap-2">
        {/* Beside a checklist (tablet) the detail carries the note; on its own the list does. */}
        {layout === 'phone' ? (
          <InlineNotice kind="caution" compact data-testid="checklists-verify">
            {tAll(CHECKLIST_VERIFY_NOTE_KEY)}
          </InlineNotice>
        ) : null}
        {missingDefaults > 0 ? (
          <Button variant="ghost" leadingIcon={ListChecks} loading={loading} onClick={() => void loadDefaults()} className="-ml-3" data-testid="checklists-load-missing">
            {t('list.loadMissing', { count: missingDefaults })}
          </Button>
        ) : null}
      </div>
    </PageContainer>
  )
}

/** The checklist that is due first, in one sentence, with the run button (Continue when a run was started). */
function NextUp({ entry, primary, onRun }: { entry: ChecklistEntry; primary: boolean; onRun: () => void }) {
  const { t } = useTranslation('ship-checks')
  const { language } = useShipClock()
  const title = entry.template.title
  const due = entry.due
  let sentence: string
  if (entry.draft) {
    const p = checklistProgress(entry.draft.answers)
    sentence = t('list.next.draft', { title, done: p.done, total: p.total })
  } else if (due.status === 'overdue') sentence = t('list.next.overdue', { title, count: Math.abs(due.daysLeft) })
  else if (due.status === 'never_done') sentence = t('list.next.never', { title })
  else if (due.status === 'due_soon') sentence = due.daysLeft === 0 ? t('list.next.today', { title }) : t('list.next.soon', { title, count: due.daysLeft })
  else sentence = t('list.next.ok', { title, date: formatYmdDisplay(due.nextDue, language) })
  return (
    <div className="flex flex-col items-start gap-3" data-testid="checklists-next">
      <p className="text-body-lg text-text">{sentence}</p>
      <Button variant={primary ? 'primary' : 'secondary'} size={primary ? 'lg' : 'md'} leadingIcon={ListChecks} onClick={onRun} data-testid="checklists-run-next">
        {runLabel(entry, (k, o) => t(k, o ?? {}))}
      </Button>
    </div>
  )
}

/** One checklist: title, how often and when it was last run, and its next due as the placard. */
function ChecklistRow({ entry, selected, onSelect }: { entry: ChecklistEntry; selected: boolean; onSelect: () => void }) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const { language } = useShipClock()
  const chip = dueChip(entry.due, (k, o) => tAll(k, o ?? {}))
  const last = entry.lastRecord ? t('list.lastRun', { date: formatYmdDisplay(entry.lastRecord.performedDate, language) }) : t('list.neverRun')
  return (
    <ListItem
      title={entry.template.title}
      supporting={
        <span className="flex flex-col gap-1">
          <FactList facts={[tAll(`shipregister:checklists.frequency.${entry.template.frequency}`), tAll(`shipregister:categoryShort.${entry.template.kind}`), last]} />
          {entry.draft ? (
            <span>
              <Tag size="sm" icon={CircleDashed} label={t('list.started')} data-testid="checklist-row-started" />
            </span>
          ) : null}
        </span>
      }
      trailing={<StatusChip kind={chip.kind} label={chip.label} size="sm" data-testid="checklist-row-due" />}
      chevron={!selected}
      selected={selected}
      onSelect={onSelect}
      data-testid="checklist-row"
      data-template-id={entry.template.id}
      data-due={entry.due.status}
    />
  )
}
