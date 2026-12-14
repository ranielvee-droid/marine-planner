import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useMatch, useNavigate, useParams, useSearchParams } from 'react-router'

import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { Button, EmptyState, InlineNotice, PageContainer } from '@/design/components'
import { ArrowLeft, LifeBuoy } from '@/design/icons'

import { useShipClock, useShipRegister } from '../register/useShipRegister'
import { ListSkeleton, NoCurrentShip, RegisterLoadError } from '../register/parts'
import { CreateEquipment } from './CreateEquipment'
import { EquipmentDetail } from './EquipmentDetail'
import { EquipmentList } from './EquipmentList'
import { type EquipmentFilters, applyFilters, filtersFromSearch, filtersToSearch, listSections, toEntries } from './model'
import { PhotoSection } from './PhotoSection'
import { useItemPhoto } from './usePhoto'

export const EQUIPMENT_BASE = '/ship/equipment'

export interface EquipmentScreenProps {
  /** Autosave debounce for the fields (tests pass 0). */
  autosaveDelay?: number
}

/**
 * The LSA/FFA register of the current ship: /ship/equipment (list), /ship/equipment/new and
 * /ship/equipment/:itemId. Phone: one panel, list then detail behind Back. Tablet: the list beside the
 * detail; from 1200 dp a third panel holds the item's photo, as in the documents register.
 */
export default function EquipmentScreen({ autosaveDelay }: EquipmentScreenProps = {}) {
  const { t } = useTranslation('ship-equipment')
  const tAll = useCallback((key: string, options?: Record<string, unknown>): string => t(key, options ?? {}), [t])
  const navigate = useNavigate()
  const location = useLocation()
  const { itemId } = useParams()
  const isNew = useMatch(`${EQUIPMENT_BASE}/new`) !== null
  const [searchParams] = useSearchParams()
  const capacity = usePanelCapacity()
  const { load, reload, upsertItem, removeItem } = useShipRegister()
  const { today, rule } = useShipClock()
  const data = load.state === 'ready' ? load.data : null
  const entries = useMemo(() => (data ? toEntries(data.items, today, rule, tAll) : []), [data, today, rule, tAll])
  const filters = useMemo(() => filtersFromSearch(searchParams), [searchParams])
  const [openedKey, setOpenedKey] = useState<string | null>(null)

  const shown = useMemo(() => listSections(applyFilters(entries, filters)).flatMap((s) => s.entries), [entries, filters])
  const selected = useMemo(() => {
    if (isNew) return null
    if (itemId) return entries.find((e) => e.item.id === itemId) ?? null
    // Tablet, nothing chosen yet: the most urgent item of the list is open beside it.
    return capacity > 1 ? (shown[0] ?? null) : null
  }, [isNew, itemId, entries, capacity, shown])
  const photo = useItemPhoto(selected?.item.id ?? null)

  // `?open=<preset key>` opens the first item of that type (deep links from Home, screenshots).
  const openType = searchParams.get('open')
  useEffect(() => {
    if (!openType || itemId || isNew || load.state !== 'ready') return
    const target = entries.find((e) => e.item.typeKey === openType)
    const params = new URLSearchParams(location.search)
    params.delete('open')
    const qs = params.toString()
    void navigate(target ? `${EQUIPMENT_BASE}/${target.item.id}${qs ? `?${qs}` : ''}` : `${EQUIPMENT_BASE}${qs ? `?${qs}` : ''}`, { replace: true })
  }, [openType, itemId, isNew, load.state, entries, location.search, navigate])

  const go = useCallback((path: string, replace = false) => void navigate(`${path}${location.search}`, { replace }), [navigate, location.search])
  const setFilters = useCallback(
    (next: EquipmentFilters) => {
      const qs = filtersToSearch(next, new URLSearchParams(location.search)).toString()
      void navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true })
    },
    [navigate, location.pathname, location.search],
  )

  if (load.state === 'loading') return <ListSkeleton testId="equipment-loading" />
  if (load.state === 'error') return <RegisterLoadError onRetry={reload} />
  if (!data) return <NoCurrentShip testId="equipment-no-ship" />

  const list = (
    <EquipmentList
      entries={entries}
      filters={filters}
      onFiltersChange={setFilters}
      selectedId={capacity > 1 ? (selected?.item.id ?? null) : null}
      revealId={capacity > 1 && itemId ? itemId : null}
      onSelect={(id) => {
        setOpenedKey(id)
        go(`${EQUIPMENT_BASE}/${id}`, capacity > 1)
      }}
      onAdd={() => {
        setOpenedKey('new')
        go(`${EQUIPMENT_BASE}/new`, capacity > 1 && Boolean(itemId))
      }}
      layout={capacity > 1 ? 'panel' : 'phone'}
    />
  )

  let detail: ReactNode = undefined
  if (isNew) {
    // The most used locations first (recognition over recall), at most eight.
    const uses = new Map<string, number>()
    for (const { item } of data.items) if (item.location.trim()) uses.set(item.location.trim(), (uses.get(item.location.trim()) ?? 0) + 1)
    const locations = [...uses.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { numeric: true })).map(([loc]) => loc).slice(0, 8)
    detail = (
      <CreateEquipment
        shipId={data.ship.id}
        today={today}
        locations={locations}
        initialType={searchParams.get('preset')}
        onCreated={(created) => {
          setOpenedKey(created.item.id)
          upsertItem(created)
          const params = new URLSearchParams(location.search)
          params.delete('preset')
          const qs = params.toString()
          void navigate(`${EQUIPMENT_BASE}/${created.item.id}${qs ? `?${qs}` : ''}`, { replace: true })
        }}
        onCancel={() => (capacity > 1 || window.history.length <= 1 ? go(EQUIPMENT_BASE, true) : void navigate(-1))}
      />
    )
  } else if (selected) {
    detail = (
      <EquipmentDetail
        key={selected.item.id}
        entry={selected}
        defects={data.defects.filter((d) => d.lsaItemId === selected.item.id)}
        person={data.person}
        today={today}
        photoLayout={capacity === 3 ? 'panel' : 'inline'}
        photo={photo}
        autosaveDelay={autosaveDelay}
        onSaved={upsertItem}
        onDeleted={(id) => {
          removeItem(id)
          reload()
          go(EQUIPMENT_BASE, true)
        }}
        onOpenDefect={(id) => void navigate(`/ship/defects/${encodeURIComponent(id)}`)}
        onAddDefect={() => void navigate(`/ship/defects/new?item=${encodeURIComponent(selected.item.id)}`)}
      />
    )
  } else if (itemId) {
    detail = (
      <PageContainer className="flex flex-col gap-3" data-testid="equipment-missing">
        <h2 className="visually-hidden" data-detail-heading>
          {t('detail.notFoundTitle')}
        </h2>
        <InlineNotice kind="info">{t('detail.notFound')}</InlineNotice>
        <div>
          <Button variant="tonal" leadingIcon={ArrowLeft} onClick={() => go(EQUIPMENT_BASE, true)}>
            {t('detail.backToList')}
          </Button>
        </div>
      </PageContainer>
    )
  } else if (capacity > 1 && entries.length > 0) {
    detail = (
      <PageContainer className="flex min-h-full items-center">
        <EmptyState icon={LifeBuoy} title={t('list.chooseTitle')} body={t('list.chooseBody')} />
      </PageContainer>
    )
  }

  const tool =
    capacity === 3 && selected ? (
      <PageContainer className="flex flex-col gap-3" data-testid="equipment-photo-panel">
        <h2 className="text-title font-strong text-text">{t('photo.title')}</h2>
        <PhotoSection key={selected.item.id} label={`${selected.label}, ${selected.item.location}`} api={photo} />
        <p className="text-label text-text-muted">{t('photo.hint')}</p>
      </PageContainer>
    ) : undefined

  return (
    <div className="contents" data-testid="equipment-register" data-panels={capacity}>
      <PanelLayout
        list={list}
        detail={detail}
        tool={tool}
        compactPanel={isNew || itemId ? 'detail' : 'list'}
        detailKey={openedKey !== null && openedKey === (isNew ? 'new' : (selected?.item.id ?? null)) ? openedKey : null}
        focusDetailOnChange
      />
    </div>
  )
}
