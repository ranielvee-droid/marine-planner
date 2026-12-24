import { useCallback, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useRepos } from '@/app/providers'
import type { HomeLeavePlanPatch } from '@/data/repositories'
import {
  AutosaveIndicator,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  DateField,
  EmptyState,
  Figures,
  HeroCard,
  HeroProgress,
  KeyValue,
  ListGroup,
  ListItem,
  Readout,
  StatusChip,
  Tag,
  TAG_ICONS,
} from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { FileText, Pencil, Plus, Ship as ShipIcon } from '@/design/icons'
import { certificateTypeLabel } from '@/domain/certificatePresets'
import { documentsForNextContract } from '@/domain/expiry'
import type { HomeLeavePlan, Ymd } from '@/domain/types'
import { addDaysYmd, compareYmd } from '@/domain/ymd'
import { contractSummary } from '@/features/home/dashboard'
import { AutosaveField } from '@/features/ship/AutosaveField'

import { currentContract, daysFromEnd, endFromDays, leavePlanFor, leaveSummary, type CurrentContract } from './contract'
import { readWhole, showNumber } from './fields'
import { NoProfile, SectionPage } from './ui'
import { useMe, type MeData } from './useMeData'
import { useLazyRecord, useSaveStatus } from './useSaveStatus'

/**
 * Contract tracker and home-leave planner (`/me/contract`). The contract figures are Home's (day 1
 * is the sign-on day); editing the contract happens on the Ship tab (one form). The planner sits
 * after the planned sign-off: leave start (defaults to the planned sign-off), leave days or an end
 * date, the target joining date, and the documents that expire before joining.
 */
export default function ContractScreen() {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const { data } = useMe()

  if (!data.person) {
    return (
      <SectionPage testId="me-contract-screen">
        <NoProfile onStart={() => void navigate('/onboarding')} />
      </SectionPage>
    )
  }

  const contract = currentContract(data)
  return (
    <SectionPage testId="me-contract-screen">
      {/* Cards size to their content: never stretched to a neighbour's height. */}
      <div className="grid grid-cols-1 items-start gap-4 medium:gap-5">
        {contract ? (
          <ContractCard contract={contract} />
        ) : (
          <Card as="section" variant="flat" aria-label={t('contract.title')}>
            <EmptyState
              className="py-4"
              icon={ShipIcon}
              title={t('contract.noneTitle')}
              body={t('contract.noneBody')}
              action={
                <Button variant="tonal" leadingIcon={Plus} onClick={() => void navigate('/ship')}>
                  {t('contract.openShip')}
                </Button>
              }
            />
          </Card>
        )}
        <HomeLeaveCard key={contract?.assignment.id ?? 'none'} data={data} contract={contract} />
      </div>
    </SectionPage>
  )
}

function ContractCard({ contract }: { contract: CurrentContract }) {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const { today, language } = useMe()
  const { assignment, ship } = contract
  const summary = contractSummary(assignment, today)
  const days = summary.daysRemaining
  const chip =
    days === null
      ? null
      : days < 0
        ? { kind: 'overdue' as const, label: t('contract.statusOverdue', { count: -days }) }
        : days === 0
          ? { kind: 'due' as const, label: t('contract.statusToday') }
          : summary.status === 'due'
            ? { kind: 'due' as const, label: t('contract.statusDue', { count: days }) }
            : null
  const notSet = t('notSet')

  return (
    <HeroCard aria-labelledby="me-contract-title" className="flex flex-col" data-testid="me-contract">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          {/* The app bar already says "Contract": the card is named by the ship, not by a second "Contract". */}
          <h2 id="me-contract-title" className="text-title font-figure-display">
            {ship?.name || t('service.unknownShip')}
          </h2>
          <p className="text-body text-on-hero-muted">{assignment.rank || notSet}</p>
        </div>
        {chip ? <StatusChip kind={chip.kind} label={chip.label} /> : <Tag icon={TAG_ICONS.current} size="md" label={t('service.current')} data-testid="current-badge" />}
      </div>

      {days === null ? (
        <p className="mt-4 max-w-[52ch] text-body text-on-hero-muted">{t('contract.noPlanned')}</p>
      ) : (
        <Readout className="mt-5" data-testid="me-contract-days" value={Math.abs(days)} qualifier={days < 0 ? t('contract.daysOver') : t('contract.daysLeft')} label={t('contract.countdown')} />
      )}

      {summary.totalDays !== null && summary.contractDay !== null ? (
        <>
          <HeroProgress
            className="mt-3"
            label={t('contract.progress')}
            value={summary.contractDay}
            max={summary.totalDays}
            valueText={t('contract.progressValue', { percent: Math.round((summary.contractDay / summary.totalDays) * 100) })}
          />
          <p data-testid="me-contract-day" className="mt-1.5 text-label text-on-hero-muted">
            <Trans t={t} i18nKey="contract.dayOf" values={{ day: summary.contractDay, total: summary.totalDays }} components={{ n: <span className="numerals text-numeral-fg" /> }} />
          </p>
        </>
      ) : summary.contractDay === null && assignment.signOnDate ? (
        <p className="mt-3 text-label text-on-hero-muted">{t('contract.beforeSignOn')}</p>
      ) : null}

      <KeyValue
        className="mt-3"
        rows={[
          { label: t('contract.signOn'), value: assignment.signOnDate ? formatYmdDisplay(assignment.signOnDate, language) : '', numeric: true },
          {
            label: t('contract.length'),
            value: assignment.contractMonths === null ? '' : <Figures text={t('contract.lengthValue', { count: assignment.contractMonths })} />,
          },
          { label: t('contract.planned'), value: assignment.plannedSignOffDate ? formatYmdDisplay(assignment.plannedSignOffDate, language) : '', numeric: true },
        ]}
        emptyText={notSet}
      />

      <Button variant="on-hero" leadingIcon={Pencil} onClick={() => void navigate(`/ship/${assignment.shipId}`)} className="mt-4 self-start" data-testid="me-contract-edit">
        {t('contract.edit')}
      </Button>
    </HeroCard>
  )
}

function HomeLeaveCard({ data, contract }: { data: MeData; contract: CurrentContract | null }) {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const db = useDb()
  const repos = useRepos()
  const { patch, today, language, autosaveDelay } = useMe()
  const personId = data.person?.id ?? ''
  const assignmentId = contract?.assignment.id ?? null
  const plannedSignOff = contract?.assignment.plannedSignOffDate ?? null
  const plan = leavePlanFor(data.leavePlans, assignmentId)
  // Remounts the leave-days field when the end date changed it (and the other way round is a date).
  const [daysKey, setDaysKey] = useState(0)
  const start = useSaveStatus('me.leave')
  const end = useSaveStatus('me.leave')
  const joining = useSaveStatus('me.leave')

  const onSaved = useCallback(
    (saved: HomeLeavePlan) =>
      patch((d) => ({ ...d, leavePlans: d.leavePlans.some((p) => p.id === saved.id) ? d.leavePlans.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...d.leavePlans] })),
    [patch],
  )
  const create = useCallback(
    (p: HomeLeavePlanPatch) => repos.homeLeavePlans.create(db, { personId, assignmentId, leaveStartDate: plannedSignOff, ...p }),
    [db, repos, personId, assignmentId, plannedSignOff],
  )
  const update = useCallback((id: string, p: HomeLeavePlanPatch) => repos.homeLeavePlans.update(db, id, p), [db, repos])
  const save = useLazyRecord<HomeLeavePlan, HomeLeavePlanPatch>({ record: plan, create, update, onSaved })

  const summary = leaveSummary(plan, plannedSignOff, today)
  const leaveStart = summary.leaveStart
  const issues = summary.documentsCheckDate ? documentsForNextContract(data.certificates, summary.documentsCheckDate, { today }) : []
  const joiningDate = plan?.targetJoiningDate ?? null
  const joiningError = joiningDate && leaveStart && compareYmd(joiningDate, leaveStart) < 0 ? t('leave.joiningBeforeStart') : undefined
  const endError = plan?.leaveEndDate && leaveStart && compareYmd(plan.leaveEndDate, leaveStart) < 0 ? t('leave.endBeforeStart') : undefined

  const setStart = (leaveStartDate: Ymd | null): void => {
    void start.run(async () => {
      // Keep the planned days; the end date follows the new start.
      const days = plan?.plannedLeaveDays ?? null
      await save({ leaveStartDate, leaveEndDate: days !== null ? endFromDays(leaveStartDate, days) : (plan?.leaveEndDate ?? null) })
    })
  }
  const setEnd = (leaveEndDate: Ymd | null): void => {
    void end.run(async () => {
      await save({ leaveEndDate, plannedLeaveDays: daysFromEnd(leaveStart, leaveEndDate), ...(plan?.leaveStartDate ? {} : { leaveStartDate: leaveStart }) })
      setDaysKey((k) => k + 1)
    })
  }

  return (
    <Card as="section" aria-labelledby="me-leave-title" className="@container flex flex-col gap-4" data-testid="me-leave">
      <CardHeader>
        <CardTitle id="me-leave-title" as="h2">
          {t('leave.title')}
        </CardTitle>
        <CardDescription>{t('leave.description')}</CardDescription>
      </CardHeader>

      {/* Two Readouts: the figure, then its name under it (no eyebrow). "—" until set. */}
      <div className="grid grid-cols-2 gap-4">
        <Readout
          size="l"
          data-testid={summary.daysRemaining !== null ? 'me-leave-remaining' : undefined}
          value={summary.daysRemaining ?? '—'}
          qualifier={summary.daysRemaining !== null ? t('units.days') : undefined}
          label={t('leave.remaining')}
          meta={
            summary.daysRemaining === null ? (
              <span data-testid="me-leave-remaining-unset">{t('leave.remainingUnset')}</span>
            ) : summary.phase ? (
              t(`leave.phase.${summary.phase}`, { count: summary.totalDays ?? 0 })
            ) : undefined
          }
        />
        <Readout
          size="l"
          data-testid={summary.daysToJoining !== null ? 'me-leave-to-joining' : undefined}
          value={summary.daysToJoining !== null ? Math.abs(summary.daysToJoining) : '—'}
          qualifier={summary.daysToJoining === null ? undefined : summary.daysToJoining < 0 ? t('leave.daysAgo') : t('units.days')}
          label={t('leave.toJoining')}
          meta={summary.daysToJoining === null ? t('leave.joiningUnset') : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 @min-[560px]:grid-cols-2">
        <div data-testid="me-leave-start" data-value={leaveStart ?? ''}>
          <DateField
            label={t('leave.start')}
            hint={summary.startIsDefault ? t('leave.startDefault') : undefined}
            value={leaveStart}
            today={today}
            autosave={<AutosaveIndicator status={start.status} onRetry={start.retry} />}
            onChange={setStart}
          />
        </div>
        <AutosaveField
          key={daysKey}
          label={t('leave.days')}
          hint={t('leave.daysHint')}
          inputMode="numeric"
          numeric
          suffix={t('units.days')}
          autoComplete="off"
          enterKeyHint="done"
          initial={showNumber(plan?.plannedLeaveDays ?? null)}
          parse={readWhole(3650)}
          display={showNumber}
          formatError={(key) => t(`errors.${key}`)}
          save={async (plannedLeaveDays) => {
            await save({ plannedLeaveDays, leaveEndDate: endFromDays(leaveStart, plannedLeaveDays), ...(plan?.leaveStartDate ? {} : { leaveStartDate: leaveStart }) })
          }}
          source="me.leave"
          delay={autosaveDelay}
          data-testid="me-leave-days"
        />
        <div data-testid="me-leave-end" data-value={summary.leaveEnd ?? ''}>
          <DateField
            label={t('leave.end')}
            hint={t('leave.endHint')}
            value={summary.leaveEnd}
            min={leaveStart ?? undefined}
            today={today}
            defaultPickerDate={leaveStart ? (addDaysYmd(leaveStart, 59) ?? undefined) : undefined}
            error={endError}
            autosave={<AutosaveIndicator status={end.status} onRetry={end.retry} />}
            onChange={setEnd}
          />
        </div>
        <div data-testid="me-leave-joining" data-value={joiningDate ?? ''}>
          <DateField
            label={t('leave.joining')}
            hint={t('leave.joiningHint')}
            value={joiningDate}
            min={leaveStart ?? undefined}
            today={today}
            defaultPickerDate={summary.leaveEnd ? (addDaysYmd(summary.leaveEnd, 1) ?? undefined) : undefined}
            clearable
            error={joiningError}
            autosave={<AutosaveIndicator status={joining.status} onRetry={joining.retry} />}
            onChange={(targetJoiningDate) => void joining.run(() => save({ targetJoiningDate, ...(plan?.leaveStartDate ? {} : { leaveStartDate: leaveStart }) }))}
          />
        </div>
      </div>

      <section aria-labelledby="me-docs-title" className="flex flex-col gap-2" data-testid="me-leave-docs">
        <h3 id="me-docs-title" className="mt-2 text-body-lg font-strong text-text">
          {t('leave.docsTitle')}
        </h3>
        {!summary.documentsCheckDate ? (
          <p className="text-body text-text-muted">{t('leave.docsNoDate')}</p>
        ) : issues.length === 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip kind="ok" label={t('leave.docsOk')} />
            <span className="text-body text-text-muted">{t('leave.docsOkBody', { date: formatYmdDisplay(summary.documentsCheckDate, language) })}</span>
          </div>
        ) : (
          <>
            <p className="text-body text-text-muted">{t('leave.docsBody', { count: issues.length, date: formatYmdDisplay(summary.documentsCheckDate, language) })}</p>
            {/* Rows inside the card: one raised level per region, so the list is plain here. */}
            <ListGroup variant="plain" label={t('leave.docsTitle')} className="-mx-4 medium:-mx-5" data-testid="me-leave-doc-list">
              {issues.map((issue) => {
                const name = certificateTypeLabel(issue.certificate, (key) => t(key))
                const open = (): void => void navigate(`/me/certificates/${issue.certificate.id}`)
                const date = issue.dueDate ? formatYmdDisplay(issue.dueDate, language) : ''
                const status =
                  issue.reason === 'expired'
                    ? { kind: 'overdue' as const, label: t('leave.docExpired') }
                    : issue.reason === 'missing_date'
                      ? { kind: 'neutral' as const, label: t('leave.docNoDate') }
                      : { kind: 'due' as const, label: t('leave.docExpiringSoon') }
                const action = issue.reason === 'missing_date' ? t('leave.docAddDate') : t('leave.docRenew')
                return (
                  <ListItem
                    key={issue.certificate.id}
                    leadingIcon={FileText}
                    title={name}
                    supporting={
                      // The document's own expiry, then its status word (the placard) and, apart from it, the
                      // action that opens the document. Below the title so the name keeps the row's width.
                      <span className="flex flex-col items-start gap-1">
                        <span>
                          {issue.reason === 'missing_date' || !date ? (
                            t('leave.docLine.missing_date')
                          ) : (
                            <Trans t={t} i18nKey={`leave.docLine.${issue.reason}`} values={{ date }} components={{ n: <span className="numerals whitespace-nowrap" /> }} />
                          )}
                        </span>
                        <span className="flex flex-wrap items-center gap-x-4">
                          <StatusChip size="sm" kind={status.kind} label={status.label} />
                          <Button variant="ghost" className="-my-2 min-w-12! px-0! whitespace-nowrap" onClick={open} aria-label={t('leave.docOpenNamed', { action, name })}>
                            {action}
                          </Button>
                        </span>
                      </span>
                    }
                    data-testid="me-leave-doc"
                  />
                )
              })}
            </ListGroup>
          </>
        )}
        <div className="-mx-2">
          <Button variant="ghost" onClick={() => void navigate('/me/certificates/next-contract')} data-testid="me-leave-docs-link">
            {t('leave.docsLink')}
          </Button>
        </div>
      </section>
    </Card>
  )
}
