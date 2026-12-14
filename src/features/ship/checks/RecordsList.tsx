import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { reportError } from '@/data/platform/errorReporting'
import { listChecklistRecords } from '@/data/repositories'
import { EmptyState, FactList, InlineNotice, ListGroup, ListItem, PageContainer, Skeleton, StatusChip } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { ClipboardList } from '@/design/icons'
import type { ChecklistRecord } from '@/domain/types'

import { useShipClock } from './useShipContext'

/** How many records the history shows at most. */
const LIMIT = 200

/** Every record of the ship's checklists, newest first. */
export function RecordsList({ shipId, onOpen }: { shipId: string; onOpen: (recordId: string) => void }) {
  const { t } = useTranslation('ship-checks')
  const db = useDb()
  const [data, setData] = useState<ChecklistRecord[] | null | 'error'>(null)
  useEffect(() => {
    let alive = true
    listChecklistRecords(db, shipId, { limit: LIMIT })
      .then((records) => {
        if (alive) setData(records)
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'checklists.records' })
        if (alive) setData('error')
      })
    return () => {
      alive = false
    }
  }, [db, shipId])

  return (
    <PageContainer className="flex flex-col gap-4" data-testid="checklist-records-screen">
      <DetailTitle>{t('records.title')}</DetailTitle>
      {data === null ? (
        <Skeleton height={216} />
      ) : data === 'error' ? (
        <InlineNotice kind="error">{t('screen.loadError')}</InlineNotice>
      ) : data.length === 0 ? (
        <EmptyState icon={ClipboardList} title={t('records.emptyTitle')} body={t('records.emptyBody')} data-testid="checklist-records-empty" />
      ) : (
        <ListGroup label={t('records.title')} inset={false} data-testid="checklist-records-all">
          {data.map((record) => (
            <RecordRow key={record.id} record={record} onSelect={() => onOpen(record.id)} />
          ))}
        </ListGroup>
      )}
    </PageContainer>
  )
}

/** One record: the checklist, its date (and ship time) and who did it; a placard when it raised defects. */
export function RecordRow({ record, defects, showTitle = true, onSelect }: { record: ChecklistRecord; defects?: number; showTitle?: boolean; onSelect: () => void }) {
  const { t } = useTranslation('ship-checks')
  const { language } = useShipClock()
  const date = formatYmdDisplay(record.performedDate, language)
  return (
    <ListItem
      title={showTitle ? record.templateTitle : <span className="numerals">{date}</span>}
      supporting={
        <FactList
          facts={[
            showTitle ? { value: date, numeric: true } : null,
            record.performedTime ? { value: record.performedTime, numeric: true } : null,
            record.performedBy ? t('records.by', { name: record.performedBy }) : null,
          ]}
        />
      }
      trailing={defects ? <StatusChip kind="overdue" size="sm" label={t('records.defects', { count: defects })} /> : undefined}
      chevron
      onSelect={onSelect}
      data-testid="checklist-record-row"
      data-record-id={record.id}
    />
  )
}
