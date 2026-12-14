import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMatch, useNavigate, useParams, useSearchParams } from 'react-router'

import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { Button, Card, EmptyState, InlineNotice, PageContainer, Skeleton } from '@/design/components'
import { ArrowLeft, RotateCcw, Ship as ShipIcon } from '@/design/icons'
import { useShipClock, useShipContext } from '@/features/ship/checks/useShipContext'

import { CertDetail } from './CertDetail'
import { CertList } from './CertList'
import { CreateCert } from './CreateCert'
import { groupEntries } from './model'
import { SHIP_CERTS_BASE, shipCertHref } from './paths'
import { useShipCertificates } from './useShipCertificates'

export interface ShipCertificatesScreenProps {
  /** Autosave debounce for the fields (tests pass 0). */
  autosaveDelay?: number
}

/**
 * Ship certificates: /ship/certificates (list), /ship/certificates/new (add) and /ship/certificates/:id
 * (detail). Phone: one panel, the list first. Tablet: the list beside the detail; with nothing chosen,
 * the first certificate that needs attention is open beside the list.
 */
export default function ShipCertificatesScreen({ autosaveDelay }: ShipCertificatesScreenProps = {}) {
  const { t } = useTranslation('ship-checks')
  const navigate = useNavigate()
  const { id } = useParams()
  const isNew = useMatch(`${SHIP_CERTS_BASE}/new`) !== null
  const [searchParams] = useSearchParams()
  const capacity = usePanelCapacity()
  const { today, language } = useShipClock()
  const { load: ctx, reload: reloadCtx } = useShipContext()
  const shipId = ctx.state === 'ready' ? (ctx.ship?.id ?? null) : null
  const { load, reload, upsert, remove } = useShipCertificates(shipId)
  const [openedKey, setOpenedKey] = useState<string | null>(null)

  // `?open=<preset key>` opens the first certificate of that type (deep links, screenshots).
  const openType = searchParams.get('open')
  useEffect(() => {
    if (!openType || !shipId || id || isNew || load.state !== 'ready') return
    const target = load.entries.find((e) => e.cert.typeKey === openType || e.cert.id === openType)
    const rest = new URLSearchParams(searchParams)
    rest.delete('open')
    const qs = rest.toString() ? `?${rest.toString()}` : ''
    void navigate(`${target ? shipCertHref(target.cert.id) : SHIP_CERTS_BASE}${qs}`, { replace: true })
  }, [openType, shipId, id, isNew, load, searchParams, navigate])

  const go = useCallback(
    (path: string, key: string | null, replace = capacity > 1) => {
      setOpenedKey(key)
      void navigate(path, { replace })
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
          {t('certs.loadError')}
        </InlineNotice>
      </PageContainer>
    )
  }
  if (!ctx.ship) {
    return (
      <PageContainer data-testid="ship-certs-no-ship">
        <EmptyState
          icon={ShipIcon}
          title={t('screen.noShipTitle')}
          body={t('certs.noShipBody')}
          action={
            <Button variant="tonal" onClick={() => void navigate('/ship')}>
              {t('screen.openShip')}
            </Button>
          }
        />
      </PageContainer>
    )
  }
  const ship = ctx.ship
  const entries = load.state === 'ready' ? load.entries : []
  const { attention, rest } = groupEntries(entries)
  const firstShown = attention[0] ?? rest[0] ?? null
  const selected = isNew ? null : id ? (entries.find((e) => e.cert.id === id) ?? null) : capacity > 1 ? firstShown : null

  const list = (
    <CertList
      entries={entries}
      layout={capacity > 1 ? 'panel' : 'phone'}
      selectedId={capacity > 1 && !isNew ? (selected?.cert.id ?? null) : null}
      onSelect={(certId) => go(shipCertHref(certId), certId)}
      onAdd={() => go(`${SHIP_CERTS_BASE}/new`, 'new', capacity > 1 && Boolean(id))}
      today={today}
      language={language}
    />
  )

  let detail: ReactNode = undefined
  if (isNew) {
    detail = (
      <CreateCert
        shipId={ship.id}
        today={today}
        initialType={searchParams.get('type')}
        onCreated={(cert) => {
          upsert(cert)
          go(shipCertHref(cert.id), cert.id, true)
        }}
        onCancel={() => (capacity > 1 || window.history.length <= 1 ? go(SHIP_CERTS_BASE, null, true) : void navigate(-1))}
      />
    )
  } else if (selected) {
    detail = (
      <CertDetail
        key={selected.cert.id}
        entry={selected}
        today={today}
        language={language}
        autosaveDelay={autosaveDelay}
        onSaved={upsert}
        onDeleted={(cert) => {
          remove(cert.id)
          go(SHIP_CERTS_BASE, null, true)
        }}
      />
    )
  } else if (id) {
    detail = (
      <PageContainer className="flex flex-col gap-3" data-testid="ship-cert-missing">
        <h2 className="visually-hidden" data-detail-heading>
          {t('screen.notFoundTitle')}
        </h2>
        <InlineNotice kind="info">{t('certs.notFound')}</InlineNotice>
        <div>
          <Button variant="tonal" leadingIcon={ArrowLeft} onClick={() => go(SHIP_CERTS_BASE, null, true)}>
            {t('screen.backToList')}
          </Button>
        </div>
      </PageContainer>
    )
  }

  const detailKey = isNew ? 'new' : (selected?.cert.id ?? null)
  return (
    <div className="contents" data-testid="ship-certs" data-panels={capacity}>
      <PanelLayout
        list={list}
        detail={detail}
        compactPanel={isNew || id ? 'detail' : 'list'}
        detailKey={openedKey !== null && openedKey === detailKey ? openedKey : null}
        focusDetailOnChange
      />
    </div>
  )
}

function ListSkeleton() {
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-3" aria-hidden data-testid="ship-certs-loading">
      <Skeleton height={24} width="60%" />
      <Card padding="none" className="flex flex-col gap-px">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} height={88} />
        ))}
      </Card>
    </PageContainer>
  )
}
