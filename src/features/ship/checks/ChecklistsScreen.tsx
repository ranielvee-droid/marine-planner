import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMatch, useNavigate, useParams, useSearchParams } from 'react-router'

import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { useDb } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { listChecklistRecords } from '@/data/repositories'
import { Button, Card, EmptyState, InlineNotice, PageContainer, Skeleton } from '@/design/components'
import { ArrowLeft, RotateCcw, Ship as ShipIcon } from '@/design/icons'

import { ChecklistList } from './ChecklistList'
import { CHECKLISTS_BASE, checklistEditHref, checklistHref, checklistRecordHref, checklistRunHref } from './paths'
import { RecordDetail } from './RecordDetail'
import { RecordsList } from './RecordsList'
import { TemplateDetail } from './TemplateDetail'
import { useChecklists } from './useChecklists'
import { useShipContext } from './useShipContext'

/**
 * Inspection checklists: /ship/checklists (list), /ship/checklists/:templateId (one checklist with its
 * records), /ship/checklists/records (every record) and /ship/checklists/records/:recordId (one record).
 * Phone: one panel, list first, the rest behind Back. Tablet: the list beside the detail; with nothing
 * chosen, the checklist that is due first is open beside the list.
 */
export default function ChecklistsScreen() {
  const { t } = useTranslation('ship-checks')
  const navigate = useNavigate()
  const { templateId, recordId } = useParams()
  const allRecords = useMatch(`${CHECKLISTS_BASE}/records`) !== null
  const capacity = usePanelCapacity()
  const { load: ctx, reload: reloadCtx } = useShipContext()
  const shipId = ctx.state === 'ready' ? (ctx.ship?.id ?? null) : null
  const { load, reload } = useChecklists(shipId)
  const [openedKey, setOpenedKey] = useState<string | null>(null)
  const db = useDb()
  const [searchParams] = useSearchParams()

  // Deep links (Home, screenshots): `?open=<preset key or id>` opens a checklist, `?run=` its run and
  // `?edit=` its editor; on /records, `?open=<preset key>` opens that checklist's latest record.
  const want = { open: searchParams.get('open'), run: searchParams.get('run'), edit: searchParams.get('edit') }
  const wantKey = want.open ?? want.run ?? want.edit
  useEffect(() => {
    if (!wantKey || !shipId || load.state !== 'ready' || templateId || recordId) return
    const entry = load.entries.find((e) => e.template.presetKey === wantKey || e.template.id === wantKey)
    const rest = new URLSearchParams(searchParams)
    for (const key of ['open', 'run', 'edit']) rest.delete(key)
    const qs = rest.toString() ? `?${rest.toString()}` : ''
    if (!entry) {
      void navigate(`${allRecords ? `${CHECKLISTS_BASE}/records` : CHECKLISTS_BASE}${qs}`, { replace: true })
      return
    }
    if (allRecords) {
      let alive = true
      listChecklistRecords(db, entry.template.shipId, { templateId: entry.template.id, limit: 1 })
        .then(([latest]) => {
          if (alive) void navigate(`${latest ? checklistRecordHref(latest.id) : `${CHECKLISTS_BASE}/records`}${qs}`, { replace: true })
        })
        .catch((err: unknown) => reportError(err, { source: 'checklists.deepLink' }))
      return () => {
        alive = false
      }
    }
    const id = entry.template.id
    const path = want.run ? checklistRunHref(id) : want.edit ? checklistEditHref(id) : checklistHref(id)
    void navigate(`${path}${qs}`, { replace: true })
  }, [wantKey, want.run, want.edit, shipId, load, templateId, recordId, allRecords, searchParams, navigate, db])

  const go = useCallback(
    (path: string, key?: string) => {
      if (key) setOpenedKey(key)
      void navigate(path, { replace: capacity > 1 })
    },
    [navigate, capacity],
  )

  if (ctx.state === 'loading' || (shipId && load.state === 'loading')) return <ListSkeleton />
  if (ctx.state === 'error' || load.state === 'error') {
    return (
      <PageContainer>
        <InlineNotice
          kind="error"
          action={
            <Button
              variant="ghost"
              leadingIcon={RotateCcw}
              onClick={() => {
                reloadCtx()
                reload()
              }}
            >
              {t('screen.retry')}
            </Button>
          }
        >
          {t('screen.loadError')}
        </InlineNotice>
      </PageContainer>
    )
  }
  if (!ctx.ship) return <NoShip />
  const ship = ctx.ship
  const entries = load.state === 'ready' ? load.entries : []

  const list = (
    <ChecklistList
      shipId={ship.id}
      entries={entries}
      layout={capacity > 1 ? 'panel' : 'phone'}
      selectedId={capacity > 1 ? (allRecords || recordId ? 'records' : (templateId ?? entries[0]?.template.id ?? null)) : null}
      onOpen={(id) => go(checklistHref(id), id)}
      onOpenRecords={() => go(`${CHECKLISTS_BASE}/records`, 'records')}
      onRun={(id) => void navigate(checklistRunHref(id))}
      onLoaded={reload}
    />
  )

  let detail: ReactNode = undefined
  let detailKey: string | null = null
  if (recordId) {
    detailKey = recordId
    detail = <RecordDetail key={recordId} recordId={recordId} onDeleted={() => go(`${CHECKLISTS_BASE}/records`)} onChanged={reload} />
  } else if (allRecords) {
    detailKey = 'records'
    detail = <RecordsList shipId={ship.id} onOpen={(id) => void navigate(checklistRecordHref(id))} />
  } else {
    const id = templateId ?? (capacity > 1 ? (entries[0]?.template.id ?? null) : null)
    const entry = id ? entries.find((e) => e.template.id === id) : undefined
    if (entry) {
      detailKey = entry.template.id
      detail = (
        <TemplateDetail
          key={entry.template.id}
          entry={entry}
          onRun={() => void navigate(checklistRunHref(entry.template.id))}
          onEdit={() => void navigate(checklistEditHref(entry.template.id))}
          onOpenRecord={(rid) => void navigate(checklistRecordHref(rid))}
        />
      )
    } else if (templateId) {
      detail = <Missing onBack={() => go(CHECKLISTS_BASE)} />
    }
  }

  return (
    <div className="contents" data-testid="checklists-screen" data-panels={capacity}>
      <PanelLayout
        list={list}
        detail={detail}
        compactPanel={templateId || recordId || allRecords ? 'detail' : 'list'}
        detailKey={openedKey !== null && openedKey === detailKey ? openedKey : null}
        focusDetailOnChange
      />
    </div>
  )
}

function NoShip() {
  const { t } = useTranslation('ship-checks')
  const navigate = useNavigate()
  return (
    <PageContainer data-testid="checklists-no-ship">
      <EmptyState
        icon={ShipIcon}
        title={t('screen.noShipTitle')}
        body={t('screen.noShipBody')}
        action={
          <Button variant="tonal" onClick={() => void navigate('/ship')}>
            {t('screen.openShip')}
          </Button>
        }
      />
    </PageContainer>
  )
}

function Missing({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation('ship-checks')
  return (
    <PageContainer className="flex flex-col gap-3" data-testid="checklist-missing">
      <h2 className="visually-hidden" data-detail-heading>
        {t('screen.notFoundTitle')}
      </h2>
      <InlineNotice kind="info">{t('screen.notFound')}</InlineNotice>
      <div>
        <Button variant="tonal" leadingIcon={ArrowLeft} onClick={onBack}>
          {t('screen.backToList')}
        </Button>
      </div>
    </PageContainer>
  )
}

function ListSkeleton() {
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-3" aria-hidden data-testid="checklists-loading">
      <Skeleton height={24} width="60%" />
      <Skeleton height={56} width={240} />
      <Card padding="none" className="flex flex-col gap-px">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} height={72} />
        ))}
      </Card>
    </PageContainer>
  )
}
