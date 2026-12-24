import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useMatch, useNavigate, useParams, useSearchParams } from 'react-router'

import { useDb } from '@/app/providers'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { reportError } from '@/data/platform/errorReporting'
import { getCertificate } from '@/data/repositories'
import { Button, Card, EmptyState, InlineNotice, PageContainer, Skeleton } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { ArrowLeft, FileText, RotateCcw } from '@/design/icons'
import type { Certificate } from '@/domain/types'

import { CertificateDetail } from './CertificateDetail'
import { CreateCertificate } from './CreateCertificate'
import { TALL_WINDOW_QUERY, useMediaQuery } from './layoutHooks'
import { applyFilters, filtersFromSearch, filtersToSearch, listSections, presetTypeLabel, toEntry, type RegisterFilters } from './model'
import { checkDate, defaultBasis, nextContractIssues, useNextContractData } from './nextContract'
import { RegisterList } from './RegisterList'
import { ScanPreviewPanel } from './ScanPreviewPanel'
import { usePendingScans } from './usePendingScans'
import { useEntries, useRegisterData, useStatusContext } from './useRegisterData'
import { useScans } from './useScans'

export interface RegisterScreenProps {
  /** Autosave debounce for the fields (tests pass 0). */
  autosaveDelay?: number
}

const BASE = '/me/certificates'

/**
 * The certificate and document register: /me/certificates (list), /me/certificates/new (create step)
 * and /me/certificates/:certId (detail). Phone: one panel, list then detail behind Back. Tablet: the
 * list beside the detail, with the scan pinned at the top of the detail on a medium tablet; from
 * 1400 dp a third panel previews the selected document's scans so the officer can edit while reading
 * it (owner's request).
 */
export default function RegisterScreen({ autosaveDelay }: RegisterScreenProps = {}) {
  const { t, i18n } = useTranslation('certificates')
  const db = useDb()
  const navigate = useNavigate()
  const location = useLocation()
  const { certId } = useParams()
  const isNew = useMatch(`${BASE}/new`) !== null
  const [searchParams] = useSearchParams()
  const capacity = usePanelCapacity()
  const tall = useMediaQuery(TALL_WINDOW_QUERY)
  const scansLayout = capacity === 3 ? 'panel' : capacity === 2 && tall ? 'pinned' : 'inline'
  const { load, reload, upsert, remove } = useRegisterData()
  const { today, alerts } = useStatusContext()
  const certificates = useMemo(() => (load.state === 'ready' ? load.data.certificates : []), [load])
  const entries = useEntries(certificates)
  const filters = useMemo(() => filtersFromSearch(searchParams), [searchParams])
  const search = location.search

  // A record outside the current list (an older, renewed version): read it on its own.
  const inList = certId ? (entries.find((e) => e.cert.id === certId) ?? null) : null
  const [extra, setExtra] = useState<{ id: string; cert: Certificate | null } | null>(null)
  useEffect(() => {
    if (!certId || isNew || load.state !== 'ready' || inList) return
    let alive = true
    getCertificate(db, certId)
      .then((cert) => {
        if (alive) setExtra({ id: certId, cert })
      })
      .catch((err: unknown) => {
        reportError(err, { source: 'certificates.get' })
        if (alive) setExtra({ id: certId, cert: null })
      })
    return () => {
      alive = false
    }
  }, [db, certId, isNew, load.state, inList])

  // The next-contract check: which documents fail it (they go into "Needs attention") and its date.
  const { load: contractLoad } = useNextContractData(today)
  const contractUntil = contractLoad.state === 'ready' ? checkDate(defaultBasis(contractLoad.data.dates), contractLoad.data.dates) : null
  const failingIds = useMemo(() => new Set(nextContractIssues(certificates, contractUntil, today).map((i) => i.certificate.id)), [certificates, contractUntil, today])
  const nextContract = useMemo(
    () => (contractLoad.state === 'ready' ? { failing: failingIds.size, date: contractUntil ? formatYmdDisplay(contractUntil, i18n.language) : null } : null),
    [contractLoad.state, failingIds, contractUntil, i18n.language],
  )

  // What the officer last opened in this screen (a row, a history entry, a new record). The detail heading
  // takes focus when it changes, so a DeX keyboard lands in the record; a document opened by URL does not.
  const [openedKey, setOpenedKey] = useState<string | null>(null)

  const shownEntries = useMemo(() => listSections(applyFilters(entries, filters), filters.sort, failingIds).flatMap((section) => section.entries), [entries, filters, failingIds])
  const { t: tAll } = useTranslation()
  const selected = useMemo(() => {
    if (isNew) return null
    if (certId) {
      if (inList) return inList
      if (extra && extra.id === certId && extra.cert) return toEntry(extra.cert, today, alerts, (k) => tAll(k))
      return null
    }
    // Tablet, nothing chosen yet: the most urgent document of the list is open beside it.
    return capacity > 1 ? (shownEntries[0] ?? null) : null
  }, [isNew, certId, inList, extra, today, alerts, tAll, capacity, shownEntries])
  const missing = Boolean(certId && !isNew && load.state === 'ready' && !inList && extra?.id === certId && extra.cert === null)

  const scans = useScans(selected?.cert.id ?? null)
  // Scans taken on the create step before the record exists; dropped when the step is left.
  const pending = usePendingScans()
  const clearPending = pending.clear
  useEffect(() => {
    if (!isNew) clearPending()
  }, [isNew, clearPending])

  // The next-contract result of the open record, shown in its status card.
  const contractIssue = useMemo(() => {
    if (!selected || !contractUntil || selected.cert.supersededById) return null
    const issue = nextContractIssues([selected.cert], contractUntil, today)[0]
    return issue ? { reason: issue.reason, date: formatYmdDisplay(contractUntil, i18n.language) } : null
  }, [selected, contractUntil, today, i18n.language])

  // `?open=<preset key>` opens the first current record of that type (deep links, screenshots).
  const openType = searchParams.get('open')
  useEffect(() => {
    if (!openType || certId || isNew || load.state !== 'ready') return
    const target = entries.find((e) => e.cert.typeKey === openType)
    const params = new URLSearchParams(location.search)
    params.delete('open')
    const qs = params.toString()
    void navigate(target ? `${BASE}/${target.cert.id}${qs ? `?${qs}` : ''}` : `${BASE}${qs ? `?${qs}` : ''}`, { replace: true })
  }, [openType, certId, isNew, load.state, entries, location.search, navigate])

  const go = useCallback((path: string, replace = false) => void navigate(`${path}${search}`, { replace }), [navigate, search])
  const setFilters = useCallback(
    (next: RegisterFilters) => {
      const params = filtersToSearch(next, new URLSearchParams(location.search))
      const qs = params.toString()
      void navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true })
    },
    [navigate, location.pathname, location.search],
  )

  if (load.state === 'loading') return <RegisterSkeleton />
  if (load.state === 'error') {
    return (
      <PageContainer>
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={reload}>
              {t('screen.retry')}
            </Button>
          }
        >
          {t('screen.loadError')}
        </InlineNotice>
      </PageContainer>
    )
  }
  const person = load.data.person
  if (!person) {
    return (
      <PageContainer>
        <InlineNotice kind="info">{t('screen.noPerson')}</InlineNotice>
      </PageContainer>
    )
  }

  const list = (
    <RegisterList
      entries={entries}
      filters={filters}
      onFiltersChange={setFilters}
      selectedId={capacity > 1 ? (selected?.cert.id ?? null) : null}
      revealId={capacity > 1 && certId && !isNew ? certId : null}
      onSelect={(id) => {
        setOpenedKey(id)
        go(`${BASE}/${id}`, capacity > 1)
      }}
      onAdd={() => {
        setOpenedKey('new')
        go(`${BASE}/new`, capacity > 1 && Boolean(certId))
      }}
      layout={capacity > 1 ? 'panel' : 'phone'}
      failingIds={failingIds}
      nextContract={nextContract}
      today={today}
    />
  )

  let detail: ReactNode = undefined
  if (isNew) {
    detail = (
      <CreateCertificate
        personId={person.id}
        today={today}
        initialType={searchParams.get('type')}
        onCreated={(cert) => {
          setOpenedKey(cert.id)
          upsert(cert)
          go(`${BASE}/${cert.id}`, true)
        }}
        onCancel={() => (capacity > 1 || window.history.length <= 1 ? go(BASE, true) : void navigate(-1))}
        pending={pending}
        scansLayout={scansLayout}
      />
    )
  } else if (selected) {
    detail = (
      <CertificateDetail
        key={selected.cert.id}
        entry={selected}
        scans={scans}
        scansLayout={scansLayout}
        today={today}
        autosaveDelay={autosaveDelay}
        onSaved={(cert) => {
          if (cert.supersededById) setExtra({ id: cert.id, cert })
          else upsert(cert)
        }}
        onRenewed={(current, previous) => {
          setOpenedKey(current.id)
          upsert(current)
          upsert(previous)
          go(`${BASE}/${current.id}`, true)
        }}
        onDeleted={(cert) => {
          remove(cert.id)
          reload()
          go(BASE, true)
        }}
        onOpen={(id) => {
          setOpenedKey(id)
          go(`${BASE}/${id}`)
        }}
        contractIssue={contractIssue}
      />
    )
  } else if (missing) {
    detail = (
      <PageContainer className="flex flex-col gap-3" data-testid="cert-missing">
        <h2 className="visually-hidden" data-detail-heading>
          {t('screen.notFoundTitle')}
        </h2>
        <InlineNotice kind="info">{t('screen.notFound')}</InlineNotice>
        <div>
          <Button variant="tonal" leadingIcon={ArrowLeft} onClick={() => go(BASE, true)}>
            {t('screen.backToList')}
          </Button>
        </div>
      </PageContainer>
    )
  } else if (certId) {
    detail = <DetailSkeleton />
  } else if (capacity > 1 && entries.length > 0) {
    detail = (
      <PageContainer className="flex min-h-full items-center">
        <EmptyState icon={FileText} title={t('list.chooseTitle')} body={t('list.chooseBody')} />
      </PageContainer>
    )
  }

  let tool: ReactNode = undefined
  if (capacity === 3 && isNew) {
    tool = <ScanPreviewPanel key="new" label={t('create.title')} shareLabel={t('types.custom')} api={pending} creating />
  } else if (capacity === 3 && (selected || entries.length > 0)) {
    tool = (
      <ScanPreviewPanel
        key={selected?.cert.id ?? 'none'}
        label={selected?.label ?? null}
        shareLabel={selected ? presetTypeLabel(selected.cert, (k) => t(k)) : t('types.custom')}
        api={selected ? scans : null}
        readOnly={Boolean(selected?.cert.supersededById)}
      />
    )
  }

  return (
    <div className="contents" data-testid="cert-register" data-panels={capacity}>
      <PanelLayout
        list={list}
        detail={detail}
        tool={tool}
        compactPanel={isNew || certId ? 'detail' : 'list'}
        // Only once the opened record is the one on screen, so focus lands in the new detail, not the old one.
        detailKey={openedKey !== null && openedKey === (isNew ? 'new' : (selected?.cert.id ?? null)) ? openedKey : null}
        focusDetailOnChange
      />
    </div>
  )
}

function RegisterSkeleton() {
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-3" aria-hidden data-testid="cert-loading">
      <Skeleton height={56} />
      <Skeleton height={48} width="70%" />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} height={72} />
      ))}
    </PageContainer>
  )
}

function DetailSkeleton() {
  return (
    <PageContainer className="flex flex-col gap-4" aria-hidden>
      <Skeleton width="40%" height={32} />
      <Card className="flex flex-col gap-3">
        <Skeleton height={32} width="30%" />
        <Skeleton height={48} />
      </Card>
    </PageContainer>
  )
}
