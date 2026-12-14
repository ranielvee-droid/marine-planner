import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { useDb } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { reportError } from '@/data/platform/errorReporting'
import { deleteNavLogEntry, listNavLog } from '@/data/repositories/navLog'
import {
  Button,
  DisclaimerBanner,
  Dialog,
  EmptyState,
  FactList,
  InlineNotice,
  KeyValue,
  ListGroup,
  ListItem,
  PageContainer,
  PillGroup,
  SectionHeader,
  Skeleton,
  toast,
} from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { Download, FileSpreadsheet, FileText, RotateCcw, Telescope } from '@/design/icons'
import { NAV_LOG_KINDS, type NavLogEntry, type NavLogKind } from '@/domain/types'

import { useAstro, type Astro } from '../astro'
import { useBodyName } from '../bodies'
import { FigureText } from '../components/figures'
import { WorkingSteps } from '../components/result'
import { exportLogCsv, exportLogPdf, type LogExportContext } from '../logExport'
import { entryFacts, entryResult, entryTitle } from '../logSummary'
import { TOOL_PATHS, logEntryPath } from '../model'

type Filter = 'all' | NavLogKind

/** A figure string (a time, a latitude) never breaks inside: its spaces become no-break spaces. */
const nbsp = (text: string): string => text.replace(/ /g, '\u00A0')
type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; entries: NavLogEntry[] }

function useLogEntries(): { load: Load; reload: () => void; remove: (id: string) => void } {
  const db = useDb()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    listNavLog(db)
      .then((entries) => alive && setLoad({ state: 'ready', entries }))
      .catch((err: unknown) => {
        reportError(err, { source: 'navigation.log.load' })
        if (alive) setLoad({ state: 'error' })
      })
    return () => {
      alive = false
    }
  }, [db, version])
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const remove = useCallback((id: string) => setLoad((prev) => (prev.state === 'ready' ? { state: 'ready', entries: prev.entries.filter((e) => e.id !== id) } : prev)), [])
  return { load, reload, remove }
}

/**
 * The navigation log: every saved result (sights, fixes, gyro checks), newest first, filtered by kind, with
 * CSV and PDF exports. An entry opens beside the list on tablets (its own screen behind Back on phones) with
 * its figures and its full working; it can be deleted after a confirm.
 */
export default function LogScreen() {
  const astro = useAstro()
  const { entryId } = useParams()
  const navigate = useNavigate()
  const capacity = usePanelCapacity()
  const { load, reload, remove } = useLogEntries()
  const [filter, setFilter] = useState<Filter>('all')
  const entries = useMemo(() => (load.state === 'ready' ? load.entries : []), [load])
  const shown = useMemo(() => (filter === 'all' ? entries : entries.filter((e) => e.kind === filter)), [entries, filter])
  const selected = entryId ? (entries.find((e) => e.id === entryId) ?? null) : null
  // Beside the list (tablets), the newest result opens at once instead of an empty detail panel.
  const first = shown[0]?.id
  const [userOpened, setUserOpened] = useState(false)
  useEffect(() => {
    if (capacity > 1 && !entryId && first) void navigate(logEntryPath(first), { replace: true })
  }, [capacity, entryId, first, navigate])

  const list = <LogList astro={astro} load={load} entries={entries} shown={shown} filter={filter} onFilter={setFilter} selectedId={entryId ?? null} onOpen={(id) => {
        setUserOpened(true)
        void navigate(logEntryPath(id), { replace: capacity > 1 && Boolean(entryId) })
      }} onRetry={reload} />
  const detail =
    entryId || capacity > 1 ? (
      <LogDetail
        astro={astro}
        entry={selected}
        missing={Boolean(entryId) && load.state === 'ready' && !selected}
        loading={load.state === 'loading' || !astro}
        onDeleted={(id) => {
          remove(id)
          void navigate(TOOL_PATHS.log, { replace: true })
        }}
      />
    ) : null
  return <PanelLayout list={list} detail={detail} compactPanel={entryId ? 'detail' : 'list'} detailKey={entryId ?? null} focusDetailOnChange={userOpened} />
}

interface LogListProps {
  astro: Astro | null
  load: Load
  entries: NavLogEntry[]
  shown: NavLogEntry[]
  filter: Filter
  onFilter: (f: Filter) => void
  selectedId: string | null
  onOpen: (id: string) => void
  onRetry: () => void
}

function LogList({ astro, load, entries, shown, filter, onFilter, selectedId, onOpen, onRetry }: LogListProps) {
  const { t, i18n } = useTranslation('navigation')
  const navigate = useNavigate()
  const bodyName = useBodyName(astro)
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null)
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: entries.length }
    for (const k of NAV_LOG_KINDS) c[k] = entries.filter((e) => e.kind === k).length
    return c
  }, [entries])

  const runExport = async (kind: 'csv' | 'pdf'): Promise<void> => {
    if (!astro || busy) return
    if (shown.length === 0) {
      toast({ message: t('export.nothing'), kind: 'info' })
      return
    }
    setBusy(kind)
    const now = new Date()
    const ymd = now.toISOString().slice(0, 10)
    const ctx: LogExportContext = { astro, t, bodyName, stamp: ymd.replace(/-/g, ''), generatedOn: formatYmdDisplay(ymd, i18n.language || 'en') }
    try {
      const saved = kind === 'csv' ? await exportLogCsv(shown, ctx) : await exportLogPdf(shown, ctx)
      toast({ message: saved.downloaded ? t('export.downloaded', { name: saved.fileName }) : t('export.saved', { name: saved.fileName }), kind: 'success' })
    } catch (err) {
      reportError(err, { source: `navigation.log.export.${kind}` })
      toast({ message: t('export.failed'), kind: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const filters = (['all', ...NAV_LOG_KINDS] as const).map((k) => ({ value: k as Filter, label: k === 'all' ? t('log.filters.all') : t(`log.filters.${k}`), count: counts[k] ?? 0 }))

  return (
    <PageContainer variant="dashboard" data-testid="nav-log">
      <DisclaimerBanner data-testid="nav-disclaimer" />
      <SectionHeader title={t('log.listTitle')} description={t('log.description')} />
      {load.state === 'loading' || !astro ? (
        <div className="flex flex-col gap-2" aria-busy>
          <Skeleton height={72} />
          <Skeleton height={72} />
          <Skeleton height={72} />
        </div>
      ) : load.state === 'error' ? (
        <InlineNotice
          kind="error"
          title={t('log.errorTitle')}
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={onRetry}>
              {t('log.retry')}
            </Button>
          }
        >
          {t('log.errorBody')}
        </InlineNotice>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={Telescope}
          title={t('log.emptyTitle')}
          body={t('log.emptyBody')}
          data-testid="nav-log-empty"
          action={
            <Button variant="tonal" onClick={() => void navigate(TOOL_PATHS.sight)}>
              {t('log.emptyAction')}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <PillGroup label={t('log.filterLabel')} options={filters} value={filter} onChange={onFilter} layout="scroll" testId="nav-log-filter" />
          {shown.length === 0 ? (
            <p className="text-body text-text-muted">{t('log.noneOfKind')}</p>
          ) : (
            <ListGroup label={t('log.listTitle')} inset={false} data-testid="nav-log-list">
              {shown.map((e) => (
                <ListItem
                  key={e.id}
                  title={entryTitle(e, t, bodyName)}
                  supporting={
                    <span className="flex flex-col gap-0.5">
                      <FigureText text={entryResult(e, astro, t)} className="text-body text-text" data-testid="nav-log-result" />
                      <FactList
                        facts={[
                          { value: nbsp(astro.formatUtc(new Date(e.observedAt))), numeric: true },
                          ...(e.kind !== 'fix' && e.lat !== null && e.lon !== null ? [{ value: nbsp(`${astro.formatLat(e.lat)}  ${astro.formatLon(e.lon)}`), numeric: true }] : []),
                        ]}
                      />
                    </span>
                  }
                  chevron
                  selected={selectedId === e.id}
                  onSelect={() => onOpen(e.id)}
                  data-testid="nav-log-row"
                  data-kind={e.kind}
                />
              ))}
            </ListGroup>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            <Button variant="secondary" leadingIcon={FileSpreadsheet} loading={busy === 'csv'} busyLabel={t('export.busy')} onClick={() => void runExport('csv')} data-testid="nav-log-csv">
              {t('export.csv')}
            </Button>
            <Button variant="secondary" leadingIcon={Download} loading={busy === 'pdf'} busyLabel={t('export.busy')} onClick={() => void runExport('pdf')} data-testid="nav-log-pdf">
              {t('export.pdf')}
            </Button>
          </div>
        </div>
      )}
    </PageContainer>
  )
}

function LogDetail({ astro, entry, missing, loading, onDeleted }: { astro: Astro | null; entry: NavLogEntry | null; missing: boolean; loading: boolean; onDeleted: (id: string) => void }) {
  const { t } = useTranslation('navigation')
  const db = useDb()
  const bodyName = useBodyName(astro)
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (loading) {
    return (
      <PageContainer variant="form" aria-busy>
        <Skeleton height={32} width="60%" />
        <div className="mt-4 flex flex-col gap-2">
          <Skeleton height={48} />
          <Skeleton height={48} />
        </div>
      </PageContainer>
    )
  }
  if (!entry || !astro) {
    return (
      <PageContainer variant="form" data-testid="nav-log-detail-empty">
        <EmptyState icon={FileText} title={missing ? t('log.missingTitle') : t('log.chooseTitle')} body={missing ? t('log.missingBody') : t('log.chooseBody')} headingLevel={2} />
      </PageContainer>
    )
  }
  const title = entryTitle(entry, t, bodyName)
  const facts = entryFacts(entry, astro, t, bodyName)
  return (
    <PageContainer variant="form" data-testid="nav-log-detail" data-kind={entry.kind}>
      <DetailTitle>{title}</DetailTitle>
      <KeyValue
        className="mt-4"
        layout="inline"
        width="full"
        rows={facts.map((f) => ({
          id: f.id,
          label: f.label,
          // Figures mono, the qualifier words ("Toward", "Low", "Nil") and the names in the UI face.
          value: f.id === 'body' || f.id === 'convention' ? f.value : <FigureText text={f.value} />,
        }))}
        data-testid="nav-log-facts"
      />
      {entry.warnings.length ? (
        <div className="mt-4 flex flex-col gap-2">
          {entry.warnings.map((w) => (
            <InlineNotice key={w} kind="caution" compact>
              {w}
            </InlineNotice>
          ))}
        </div>
      ) : null}
      {entry.steps.length ? (
        <section className="mt-6" aria-labelledby="nav-log-working">
          <h3 id="nav-log-working" className="mb-1 text-title font-strong text-text">
            {t('log.working')}
          </h3>
          <WorkingSteps steps={entry.steps} collapsible={false} testId="nav-log-working" />
        </section>
      ) : null}
      {entry.notes ? <p className="mt-4 text-body text-text">{entry.notes}</p> : null}
      <div className="mt-8 border-t border-divider pt-4">
        <Button variant="danger-ghost" onClick={() => setConfirm(true)} data-testid="nav-log-delete">
          {t('log.delete')}
        </Button>
      </div>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        role="alertdialog"
        title={t('log.deleteTitle')}
        description={t('log.deleteBody')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              {t('log.keep')}
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              data-testid="nav-log-delete-confirm"
              onClick={() => {
                setDeleting(true)
                deleteNavLogEntry(db, entry.id)
                  .then(() => {
                    setConfirm(false)
                    toast({ message: t('log.deleted'), kind: 'success' })
                    onDeleted(entry.id)
                  })
                  .catch((err: unknown) => {
                    reportError(err, { source: 'navigation.log.delete' })
                    toast({ message: t('log.deleteFailed'), kind: 'error' })
                  })
                  .finally(() => setDeleting(false))
              }}
            >
              {t('log.deleteConfirm')}
            </Button>
          </>
        }
      />
    </PageContainer>
  )
}
