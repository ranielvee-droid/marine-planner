import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMatch, useNavigate, useParams, useSearchParams } from 'react-router'

import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { Button, EmptyState, InlineNotice, PageContainer } from '@/design/components'
import { ArrowLeft, ClipboardList } from '@/design/icons'

import { ListSkeleton, NoCurrentShip, RegisterLoadError } from '../register/parts'
import { useShipClock, useShipRegister } from '../register/useShipRegister'
import { CreateDefect } from './CreateDefect'
import { DefectDetail } from './DefectDetail'
import { DefectList } from './DefectList'
import { defectSections, equipmentLabel, toDefectEntries } from './model'

const BASE = '/ship/defects'

export interface DefectsScreenProps {
  autosaveDelay?: number
}

/**
 * Defects of the current ship: /ship/defects (open first, then closed), /ship/defects/new and
 * /ship/defects/:defectId. Each links to its equipment and to the checklist record that found it.
 */
export default function DefectsScreen({ autosaveDelay }: DefectsScreenProps = {}) {
  const { t } = useTranslation('ship-equipment')
  const tAll = useCallback((key: string, options?: Record<string, unknown>): string => t(key, options ?? {}), [t])
  const navigate = useNavigate()
  const { defectId } = useParams()
  const isNew = useMatch(`${BASE}/new`) !== null
  const [searchParams] = useSearchParams()
  const capacity = usePanelCapacity()
  const { load, reload, upsertDefect, removeDefect } = useShipRegister()
  const { today } = useShipClock()
  const data = load.state === 'ready' ? load.data : null
  const entries = useMemo(() => (data ? toDefectEntries(data.defects, data.items, data.links, tAll) : []), [data, tAll])
  const equipment = useMemo(
    () => (data ? data.items.map(({ item }) => ({ id: item.id, label: equipmentLabel(item, tAll) })).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })) : []),
    [data, tAll],
  )
  const [openedKey, setOpenedKey] = useState<string | null>(null)

  const ordered = useMemo(() => {
    const { open, closed } = defectSections(entries)
    return [...open, ...closed]
  }, [entries])
  const selected = isNew ? null : defectId ? (entries.find((e) => e.defect.id === defectId) ?? null) : capacity > 1 ? (ordered[0] ?? null) : null
  const go = (path: string, replace = false): void => void navigate(path, { replace })

  if (load.state === 'loading') return <ListSkeleton testId="defects-loading" />
  if (load.state === 'error') return <RegisterLoadError onRetry={reload} />
  if (!data) return <NoCurrentShip testId="defects-no-ship" />

  const list = (
    <DefectList
      entries={entries}
      selectedId={capacity > 1 ? (selected?.defect.id ?? null) : null}
      layout={capacity > 1 ? 'panel' : 'phone'}
      onSelect={(id) => {
        setOpenedKey(id)
        go(`${BASE}/${id}`, capacity > 1)
      }}
      onAdd={() => {
        setOpenedKey('new')
        go(`${BASE}/new`, capacity > 1 && Boolean(defectId))
      }}
    />
  )

  let detail: ReactNode = undefined
  if (isNew) {
    detail = (
      <CreateDefect
        shipId={data.ship.id}
        today={today}
        equipment={equipment}
        initialItemId={searchParams.get('item')}
        onCreated={(defect) => {
          setOpenedKey(defect.id)
          upsertDefect(defect)
          go(`${BASE}/${defect.id}`, true)
        }}
        onCancel={() => (capacity > 1 || window.history.length <= 1 ? go(BASE, true) : void navigate(-1))}
      />
    )
  } else if (selected) {
    detail = (
      <DefectDetail
        key={selected.defect.id}
        entry={selected}
        equipment={equipment}
        today={today}
        autosaveDelay={autosaveDelay}
        onSaved={upsertDefect}
        onDeleted={(id) => {
          removeDefect(id)
          go(BASE, true)
        }}
        onOpenItem={(id) => go(`/ship/equipment/${encodeURIComponent(id)}`)}
        onOpenRecord={(href) => go(href)}
      />
    )
  } else if (defectId) {
    detail = (
      <PageContainer className="flex flex-col gap-3" data-testid="defect-missing">
        <h2 className="visually-hidden" data-detail-heading>
          {t('defects.notFoundTitle')}
        </h2>
        <InlineNotice kind="info">{t('defects.notFound')}</InlineNotice>
        <div>
          <Button variant="tonal" leadingIcon={ArrowLeft} onClick={() => go(BASE, true)}>
            {t('defects.backToList')}
          </Button>
        </div>
      </PageContainer>
    )
  } else if (capacity > 1 && entries.length > 0) {
    detail = (
      <PageContainer className="flex min-h-full items-center">
        <EmptyState icon={ClipboardList} title={t('defects.chooseTitle')} body={t('defects.chooseBody')} />
      </PageContainer>
    )
  }

  return (
    <div className="contents" data-testid="defects-screen" data-panels={capacity}>
      <PanelLayout
        list={list}
        detail={detail}
        compactPanel={isNew || defectId ? 'detail' : 'list'}
        detailKey={openedKey !== null && openedKey === (isNew ? 'new' : (selected?.defect.id ?? null)) ? openedKey : null}
        focusDetailOnChange
      />
    </div>
  )
}
