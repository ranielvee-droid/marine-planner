import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { reportError } from '@/data/platform/errorReporting'
import { getChecklistRecord, listChecklistRecords, listChecklistTemplateItems } from '@/data/repositories'
import { Button, Card, CardHeader, CardTitle, FactList, InlineNotice, ListGroup, PageContainer, ProgressBar, SectionHeader, Skeleton, StatusChip } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { ClipboardList, ListChecks, Pencil } from '@/design/icons'
import { CHECKLIST_VERIFY_NOTE_KEY } from '@/domain/checklistTemplates'
import { checklistProgress, groupBySection } from '@/domain/checklistRun'
import type { ChecklistRecord, ChecklistTemplateItem } from '@/domain/types'

import { type ChecklistEntry, dueChip, runLabel } from './model'
import { RecordRow } from './RecordsList'
import { useShipClock } from './useShipContext'

export interface TemplateDetailProps {
  entry: ChecklistEntry
  onRun: () => void
  onEdit: () => void
  onOpenRecord: (recordId: string) => void
}

/** How many records the checklist shows; the rest are under "Checklist records". */
const RECENT = 8

/**
 * One checklist: when it is due and when it was last run, Run (or Continue) as the one primary, what
 * it covers section by section, Edit, and its recent records.
 */
export function TemplateDetail({ entry, onRun, onEdit, onOpenRecord }: TemplateDetailProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const db = useDb()
  const { language } = useShipClock()
  const template = entry.template
  const [data, setData] = useState<{ lines: ChecklistTemplateItem[]; records: ChecklistRecord[]; defects: Map<string, number> } | null | 'error'>(null)
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [lines, records] = await Promise.all([listChecklistTemplateItems(db, template.id), listChecklistRecords(db, template.shipId, { templateId: template.id, limit: RECENT })])
        // Defects raised by each recent record (a handful of reads), for the placard on its row.
        const full = await Promise.all(records.map((r) => getChecklistRecord(db, r.id)))
        const defects = new Map(full.flatMap((f) => (f ? [[f.record.id, f.defects.length] as const] : [])))
        if (alive) setData({ lines, records, defects })
      } catch (err) {
        reportError(err, { source: 'checklists.template' })
        if (alive) setData('error')
      }
    })()
    return () => {
      alive = false
    }
  }, [db, template.id, template.shipId])

  const chip = dueChip(entry.due, (k, o) => tAll(k, o ?? {}))
  const date = (ymd: string) => formatYmdDisplay(ymd, language)
  const progress = entry.draft ? checklistProgress(entry.draft.answers) : null
  const sections = data && data !== 'error' ? groupBySection(data.lines) : []

  return (
    <PageContainer className="flex flex-col gap-5" data-testid="checklist-detail" data-template-id={template.id}>
      <DetailTitle>{template.title}</DetailTitle>

      <Card as="section" aria-labelledby="checklist-due-title" className="flex flex-col gap-4">
        <CardHeader trailing={<StatusChip kind={chip.kind} label={chip.label} data-testid="checklist-due" />}>
          <CardTitle id="checklist-due-title" as="h3">
            {t('template.dueTitle')}
          </CardTitle>
        </CardHeader>
        <FactList
          layout="stack"
          size="body"
          facts={[
            { label: t('template.frequency'), value: tAll(`shipregister:checklists.frequency.${template.frequency}`) },
            { label: t('template.kind'), value: tAll(`shipregister:categories.${template.kind}`) },
            { label: t('template.lastRun'), value: entry.lastRecord ? date(entry.lastRecord.performedDate) : t('template.never'), numeric: Boolean(entry.lastRecord) },
            { label: t('template.nextDue'), value: date(entry.due.nextDue), numeric: true },
          ]}
        />
        {progress ? (
          <div className="flex flex-col gap-2" data-testid="checklist-draft">
            <p className="text-body text-text">{t('template.draft')}</p>
            <ProgressBar value={progress.done} max={progress.total} label={t('run.progressLabel')} valueText={tAll('shipregister:checklists.progress', { done: progress.done, total: progress.total })} />
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" leadingIcon={ListChecks} onClick={onRun} data-testid="checklist-run">
            {runLabel(entry, (k, o) => t(k, o ?? {}))}
          </Button>
        </div>
      </Card>

      <section aria-labelledby="checklist-lines-title" className="flex flex-col gap-2">
        <SectionHeader
          as="h3"
          id="checklist-lines-title"
          title={t('template.linesTitle')}
          description={data && data !== 'error' ? t('template.linesCount', { count: data.lines.length }) : undefined}
          action={
            <Button variant="ghost" leadingIcon={Pencil} onClick={onEdit} data-testid="checklist-edit">
              {t('template.edit')}
            </Button>
          }
        />
        {data === null ? (
          <Skeleton height={160} />
        ) : data === 'error' ? (
          <InlineNotice kind="error">{t('screen.loadError')}</InlineNotice>
        ) : data.lines.length === 0 ? (
          <p className="text-body text-text-muted">{t('template.noLines')}</p>
        ) : (
          <div className="flex flex-col gap-4">
            {sections.map((section, index) => (
              <div key={`${section.section ?? ''}-${index}`} className="flex flex-col gap-1">
                {section.section ? <h4 className="text-label font-strong text-text-muted">{section.section}</h4> : null}
                <ul className="m-0 flex list-none flex-col p-0">
                  {section.lines.map(({ line }) => (
                    <li key={line.id} className="border-b border-divider py-2 text-body text-text last:border-b-0">
                      {line.text}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {template.presetKey ? (
          <InlineNotice kind="caution" compact>
            {tAll(CHECKLIST_VERIFY_NOTE_KEY)}
          </InlineNotice>
        ) : null}
      </section>

      <section aria-labelledby="checklist-records-title" className="flex flex-col gap-2">
        <SectionHeader as="h3" id="checklist-records-title" title={t('template.recordsTitle')} />
        {data === null ? (
          <Skeleton height={72} />
        ) : data === 'error' ? null : data.records.length === 0 ? (
          <p className="flex items-start gap-2 text-body text-text-muted">
            <ClipboardList aria-hidden size={20} className="mt-0.5 shrink-0" />
            <span>{t('template.noRecords')}</span>
          </p>
        ) : (
          <ListGroup label={t('template.recordsTitle')} inset={false} data-testid="checklist-records">
            {data.records.map((record) => (
              <RecordRow key={record.id} record={record} defects={data.defects.get(record.id) ?? 0} showTitle={false} onSelect={() => onOpenRecord(record.id)} />
            ))}
          </ListGroup>
        )}
      </section>
    </PageContainer>
  )
}
