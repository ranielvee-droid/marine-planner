import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { useDb, useSettings } from '@/app/providers'
import { DetailTitle } from '@/app/shell/pageTitle'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import {
  Button,
  Card,
  EmptyState,
  InlineNotice,
  ListGroup,
  ListItem,
  Numeral,
  PageContainer,
  PageGrid,
  SectionHeader,
  Skeleton,
  Tag,
  TAG_ICONS,
  toast,
} from '@/design/components'
import { Anchor, Plus, RotateCcw, Ship as ShipIcon } from '@/design/icons'
import type { Ship, ShipAssignment, WatchSchedule } from '@/domain/types'
import { formatYmdDisplay } from '@/design/dates'
import { todayYmd } from '@/lib/dates'
import { DateRange } from '@/features/me/DateRange'
import { assignmentSpan } from '@/features/me/seaService'

import { AddShipSheet } from './AddShipSheet'
import { AssignmentCard } from './AssignmentCard'
import { ShipSections } from './hub/ShipSections'
import { sectionSummaries } from './hub/summary'
import { useShipClock, useShipRegister } from './register/useShipRegister'
import { ShipParticularsCard } from './ShipParticularsCard'
import { SignOffDialog } from './SignOffDialog'
import { ShipFactsLine } from './ShipFactsLine'
import { createShipWithAssignment, signOffAssignment, type NewShipInput } from './shipActions'
import { pickShipId, useShipData, type ShipData } from './useShipData'

export interface ShipScreenProps {
  /** Autosave debounce for the fields (tests pass 0). */
  autosaveDelay?: number
}

/**
 * The Ship hub: the current ship's register sections (equipment, checklists, certificates, defects,
 * reports) with what is due first, then its particulars and your contract. Phone: one column, the ships
 * list under it. Tablet: the ships list beside the ship, the sections as tiles in the page grid.
 */
export default function ShipScreen({ autosaveDelay }: ShipScreenProps = {}) {
  const { t, i18n } = useTranslation('ship')
  const capacity = usePanelCapacity()
  const register = useShipRegister()
  const clock = useShipClock()
  const db = useDb()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const { shipId: shipIdParam } = useParams()
  const { load, reload, patch } = useShipData()
  const language = i18n.language
  const today = todayYmd(settings.time.zoneOffsetMinutes)

  const [signOffOpen, setSignOffOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [busy, setBusy] = useState(false)

  const openAdd = useCallback(() => {
    setFormKey((k) => k + 1)
    setAddOpen(true)
  }, [])

  const onShipSaved = useCallback(
    (ship: Ship) =>
      patch((d) => ({
        ...d,
        ships: d.ships.map((s) => (s.id === ship.id ? ship : s)),
      })),
    [patch],
  )
  const onAssignmentSaved = useCallback(
    (a: ShipAssignment) =>
      patch((d) => ({
        ...d,
        assignments: d.assignments.map((x) => (x.id === a.id ? a : x)),
      })),
    [patch],
  )
  const onScheduleSaved = useCallback((schedule: WatchSchedule) => patch((d) => ({ ...d, schedule })), [patch])

  if (load.state === 'loading') return <ShipSkeleton />
  if (load.state === 'error') {
    return (
      <PageContainer>
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={reload}>
              {t('retry')}
            </Button>
          }
        >
          {t('loadError')}
        </InlineNotice>
      </PageContainer>
    )
  }

  const data = load.data
  const shipId = pickShipId(data, shipIdParam)
  const ship = data.ships.find((s) => s.id === shipId) ?? null
  const contracts = data.assignments.filter((a) => a.shipId === shipId)
  const current = contracts.find((a) => a.isCurrent) ?? null
  const earlier = contracts.filter((a) => !a.isCurrent)
  // Any current contract of the person (on any ship): adding a current contract elsewhere would end it.
  const openContract = data.assignments.find((a) => a.isCurrent) ?? null

  const confirmSignOff = async (date: string): Promise<void> => {
    if (!current || !ship) return
    setBusy(true)
    try {
      const updated = await signOffAssignment(db, current.id, date)
      onAssignmentSaved(updated)
      setSignOffOpen(false)
      // The current ship changed (none now): its register leaves Home and the alerts.
      requestAlertsReschedule(db)
      register.reload()
      void haptics.success()
      toast({
        message: t('signOff.done', { ship: ship.name }),
        kind: 'success',
        action: { label: t('signOff.addNew'), onAction: openAdd },
      })
    } catch (err) {
      reportError(err, { source: 'ship.signOff' })
      void haptics.error()
      toast({ message: t('signOff.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const submitAdd = async (input: Omit<NewShipInput, 'personId'>): Promise<void> => {
    setBusy(true)
    try {
      const { ship: created } = await createShipWithAssignment(db, {
        ...input,
        personId: data.person?.id ?? null,
      })
      setAddOpen(false)
      void haptics.success()
      toast({
        message: t('add.done', { ship: created.name }),
        kind: 'success',
      })
      reload()
      if (input.startContract !== false) {
        // A new current contract moves the register, Home and the alerts to this ship.
        requestAlertsReschedule(db)
        register.reload()
      }
      void navigate(`/ship/${created.id}`)
    } catch (err) {
      reportError(err, { source: 'ship.add' })
      void haptics.error()
      toast({ message: t('add.failed'), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const sheets = (
    <>
      <AddShipSheet
        key={`add-${formKey}`}
        open={addOpen}
        defaultRank={data.person?.rank ?? ''}
        openContractShip={openContract ? data.ships.find((s) => s.id === openContract.shipId)?.name ?? t('list.title') : null}
        today={today}
        language={language}
        busy={busy}
        onCancel={() => setAddOpen(false)}
        onSubmit={(input) => void submitAdd(input)}
      />
      {current && ship ? (
        <SignOffDialog
          key={`off-${current.id}-${signOffOpen}`}
          open={signOffOpen}
          shipName={ship.name}
          assignment={current}
          today={today}
          language={language}
          busy={busy}
          onCancel={() => setSignOffOpen(false)}
          onConfirm={(date) => void confirmSignOff(date)}
        />
      ) : null}
    </>
  )

  if (!ship) {
    return (
      <PageContainer>
        <EmptyState
          data-testid="ship-empty"
          icon={ShipIcon}
          title={t('empty.title')}
          body={t('empty.body')}
          action={
            <Button variant="tonal" leadingIcon={Plus} onClick={openAdd}>
              {t('empty.action')}
            </Button>
          }
        />
        {sheets}
      </PageContainer>
    )
  }

  const list = <ShipList data={data} selectedId={ship.id} onSelect={(id) => void navigate(`/ship/${id}`)} onAdd={openAdd} />

  // The register sections belong to the current contract's ship (ship records follow the ship).
  const registerData = register.load.state === 'ready' ? register.load.data : null
  const sections = registerData && registerData.ship.id === ship.id ? sectionSummaries(registerData, clock.today, clock.rule, (k, o) => t(k, o ?? {})) : null

  const detail = (
    // A hub: full width, the sections as tiles from 840 dp; the forms keep their own width inside the grid.
    <PageContainer variant="dashboard" className="@container/page flex flex-col gap-6 medium:gap-8" data-testid="ship-detail">
      <header className="flex flex-col gap-2">
        {shipIdParam ? (
          <DetailTitle>{ship.name}</DetailTitle>
        ) : (
          // The Ship tab root keeps the short bar title "Ship" (no Back, so the bar title shares its row with
          // the theme control): the ship's name is the content's first heading, and a long name wraps here.
          <h2 data-detail-heading="" className="text-headline font-strong text-balance text-text" data-testid="ship-name">
            {ship.name}
          </h2>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {current ? <Tag icon={TAG_ICONS.current} size="md" data-testid="current-badge" label={t('list.current')} /> : null}
          <ShipFactsLine ship={ship} language={language} />
        </div>
      </header>
      {sections ? <ShipSections sections={sections} layout={capacity > 1 ? 'tiles' : 'rows'} /> : null}
      <PageGrid columns={2}>
        <ShipParticularsCard key={`p-${ship.id}`} ship={ship} onSaved={onShipSaved} delay={autosaveDelay} />
        {current ? (
          <AssignmentCard
            key={`a-${current.id}`}
            assignment={current}
            schedule={data.schedule}
            language={language}
            onSaved={onAssignmentSaved}
            onScheduleSaved={onScheduleSaved}
            onSignOff={() => setSignOffOpen(true)}
            delay={autosaveDelay}
          />
        ) : (
          <InlineNotice
            kind="info"
            title={t('assignment.noCurrentTitle')}
            action={
              <Button variant="ghost" leadingIcon={Plus} onClick={openAdd}>
                {t('signOff.addNew')}
              </Button>
            }
          >
            {t('assignment.noCurrentBody')}
          </InlineNotice>
        )}
        <section aria-labelledby="ship-earlier-title" className="col-span-full max-w-4xl">
          <SectionHeader as="h2" title={<span id="ship-earlier-title">{t('previous.title')}</span>} />
          {earlier.length === 0 ? (
            <p className="mt-2 text-body text-text-muted">{t('previous.empty')}</p>
          ) : (
            <ListGroup label={t('previous.title')} className="mt-2" data-testid="ship-earlier">
              {earlier.map((a) => (
                <ContractRow key={a.id} assignment={a} today={today} language={language} />
              ))}
            </ListGroup>
          )}
        </section>
      </PageGrid>
    </PageContainer>
  )

  return (
    <>
      <PanelLayout list={list} detail={detail} stackOnCompact={['detail', 'list']} />
      {sheets}
    </>
  )
}

function ContractRow({ assignment, today, language }: { assignment: ShipAssignment; today: string; language: string }) {
  const { t } = useTranslation('ship')
  const span = assignmentSpan(assignment, today)
  const from = assignment.signOnDate ? formatYmdDisplay(assignment.signOnDate, language) : t('notSet')
  const to = assignment.signOffDate ? formatYmdDisplay(assignment.signOffDate, language) : assignment.isCurrent ? t('previous.ongoing') : t('notSet')
  return (
    <ListItem
      leadingIcon={Anchor}
      title={assignment.rank || t('previous.contract')}
      supporting={<DateRange from={from} to={to} joiner={t('previous.rangeTo')} />}
      trailing={span ? <Numeral value={span.days} unit={t('previous.daysUnit')} /> : undefined}
    />
  )
}

function ShipList({ data, selectedId, onSelect, onAdd }: { data: ShipData; selectedId: string; onSelect: (id: string) => void; onAdd: () => void }) {
  const { t } = useTranslation('ship')
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-3" data-testid="ship-list">
      <SectionHeader as="h2" title={t('list.title')} />
      <ListGroup label={t('list.title')}>
        {data.ships.map((ship) => {
          const contracts = data.assignments.filter((a) => a.shipId === ship.id)
          const isCurrent = contracts.some((a) => a.isCurrent)
          return (
            <ListItem
              key={ship.id}
              leadingIcon={ShipIcon}
              title={ship.name}
              supporting={
                isCurrent ? (
                  <Tag icon={TAG_ICONS.current} size="sm" label={t('list.current')} className="mt-0.5" />
                ) : contracts.length > 0 ? (
                  t('list.previous')
                ) : (
                  t('list.noContract')
                )
              }
              selected={ship.id === selectedId}
              onSelect={() => onSelect(ship.id)}
            />
          )
        })}
      </ListGroup>
      <div>
        <Button variant="tonal" leadingIcon={Plus} onClick={onAdd} data-testid="ship-add">
          {t('list.add')}
        </Button>
      </div>
    </PageContainer>
  )
}

function ShipSkeleton() {
  return (
    <PageContainer variant="dashboard" className="flex flex-col gap-4" aria-hidden data-testid="ship-loading">
      <Skeleton width="40%" height={32} />
      <Skeleton width="60%" height={24} />
      <Card padding="none" className="flex flex-col">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} height={72} />
        ))}
      </Card>
    </PageContainer>
  )
}
