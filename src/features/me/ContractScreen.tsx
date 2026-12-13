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
  KeyValue,
  ListGroup,
  ListItem,
  Numeral,
  ProgressBar,
  StatusChip,
} from '@/design/components'
import { ChevronRight, FileText, Pencil, Plus, Ship as ShipIcon } from '@/design/icons'
import { certificateTypeLabel } from '@/domain/certificatePresets'
import { documentsForNextContract } from '@/domain/expiry'
import type { HomeLeavePlan, Ymd } from '@/domain/types'
import { addDaysYmd, compareYmd } from '@/domain/ymd'
import { formatYmd } from '@/lib/dates'
import { contractSummary } from '@/features/home/dashboard'
import { AutosaveField } from '@/features/ship/AutosaveField'
import { CurrentBadge } from '@/features/ship/CurrentBadge'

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
    <SectionPage testId="me-contract-screen" className="@container">
      <div className="grid grid-cols-1 gap-4 @min-[880px]:grid-cols-2 medium:gap-5">
        {contract ? (
          <ContractCard contract={contract} />
        ) : (
          <Card as="section" aria-labelledby="me-contract-title">
            <CardHeader>
              <CardTitle id="me-contract-title" as="h2">
                {t('contract.title')}
              </CardTitle>
            </CardHeader>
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
    <Card as="section" aria-labelledby="me-contract-title" className="flex flex-col gap-3" data-testid="me-contract">
      <CardHeader trailing={chip ? <StatusChip kind={chip.kind} label={chip.label} /> : <CurrentBadge size="md" label={t('service.current')} />}>
        <CardTitle id="me-contract-title" as="h2">
          {t('contract.title')}
        </CardTitle>
        <p className="mt-1 text-body-lg font-strong text-text">{ship?.name || t('service.unknownShip')}</p>
        <p className="text-body text-text-muted">{assignment.rank || notSet}</p>
      </CardHeader>

      {days === null ? (
        <p className="text-body text-text-muted">{t('contract.noPlanned')}</p>
      ) : (
        <div className="flex flex-col">
          <span className="text-label font-strong text-text-muted">{t('contract.countdown')}</span>
          <Numeral data-testid="me-contract-days" size="xl" value={Math.abs(days)} qualifier={days < 0 ? t('contract.daysOver') : t('contract.daysLeft')} />
        </div>
      )}

      {summary.totalDays !== null && summary.contractDay !== null ? (
        <div className="flex flex-col gap-1.5">
          <ProgressBar
            label={t('contract.progress')}
            value={summary.contractDay}
            max={summary.totalDays}
            tone={summary.status === 'overdue' ? 'overdue' : summary.status === 'due' ? 'due' : 'accent'}
            valueText={t('contract.progressValue', { percent: Math.round((summary.contractDay / summary.totalDays) * 100) })}
          />
          <p data-testid="me-contract-day" className="text-label text-text-muted">
            <Trans t={t} i18nKey="contract.dayOf" values={{ day: summary.contractDay, total: summary.totalDays }} components={{ n: <span className="numerals text-numeral-fg" /> }} />
          </p>
        </div>
      ) : summary.contractDay === null && assignment.signOnDate ? (
        <p className="text-label text-text-muted">{t('contract.beforeSignOn')}</p>
      ) : null}

      <KeyValue
        rows={[
          { label: t('contract.signOn'), value: assignment.signOnDate ? formatYmd(assignment.signOnDate, language) : '', numeric: true },
          {
            label: t('contract.length'),
            value:
              assignment.contractMonths === null ? (
                ''
              ) : (
                <span className="inline-flex items-baseline gap-1.5">
                  <Numeral value={assignment.contractMonths} />
                  {t('contract.monthsWord', { count: assignment.contractMonths })}
                </span>
              ),
          },
          { label: t('contract.planned'), value: assignment.plannedSignOffDate ? formatYmd(assignment.plannedSignOffDate, language) : '', numeric: true },
        ]}
        emptyText={notSet}
      />

      <div className="mt-auto -mx-2 flex justify-end">
        <Button variant="secondary" leadingIcon={Pencil} onClick={() => void navigate(`/ship/${assignment.shipId}`)} data-testid="me-contract-edit">
          {t('contract.edit')}
        </Button>
      </div>
    </Card>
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

      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col">
          <span className="text-label font-strong text-text-muted">{t('leave.remaining')}</span>
          {summary.daysRemaining !== null ? (
            <Numeral data-testid="me-leave-remaining" size="l" value={summary.daysRemaining} qualifier={t('units.days')} />
          ) : (
            <span className="text-body text-text-muted" data-testid="me-leave-remaining-unset">
              {t('leave.remainingUnset')}
            </span>
          )}
          {summary.phase ? <span className="text-label text-text-muted">{t(`leave.phase.${summary.phase}`, { count: summary.totalDays ?? 0 })}</span> : null}
        </div>
        <div className="flex flex-col">
          <span className="text-label font-strong text-text-muted">{t('leave.toJoining')}</span>
          {summary.daysToJoining !== null ? (
            <Numeral data-testid="me-leave-to-joining" size="l" value={Math.abs(summary.daysToJoining)} qualifier={summary.daysToJoining < 0 ? t('leave.daysAgo') : t('units.days')} />
          ) : (
            <span className="text-body text-text-muted">{t('leave.joiningUnset')}</span>
          )}
        </div>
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
        <h3 id="me-docs-title" className="text-body-lg font-strong text-text">
          {t('leave.docsTitle')}
        </h3>
        {!summary.documentsCheckDate ? (
          <p className="text-body text-text-muted">{t('leave.docsNoDate')}</p>
        ) : issues.length === 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip kind="ok" label={t('leave.docsOk')} />
            <span className="text-body text-text-muted">{t('leave.docsOkBody', { date: formatYmd(summary.documentsCheckDate, language) })}</span>
          </div>
        ) : (
          <>
            <p className="text-body text-text-muted">{t('leave.docsBody', { count: issues.length, date: formatYmd(summary.documentsCheckDate, language) })}</p>
            <ListGroup label={t('leave.docsTitle')} data-testid="me-leave-doc-list">
              {issues.map((issue) => (
                <ListItem
                  key={issue.certificate.id}
                  leadingIcon={FileText}
                  title={certificateTypeLabel(issue.certificate, (key) => t(key))}
                  supporting={t(`certificates:nextContract.${issue.reason}`, { date: issue.dueDate ? formatYmd(issue.dueDate, language) : '' })}
                  trailing={
                    <StatusChip
                      size="sm"
                      kind={issue.reason === 'expired' ? 'overdue' : issue.reason === 'missing_date' ? 'neutral' : 'due'}
                      label={issue.reason === 'expired' ? t('leave.docExpired') : issue.reason === 'missing_date' ? t('leave.docNoDate') : t('leave.docRenew')}
                    />
                  }
                  onSelect={() => void navigate(`/me/certificates/${issue.certificate.id}`)}
                />
              ))}
            </ListGroup>
          </>
        )}
        <div className="-mx-2">
          <Button variant="ghost" trailingIcon={ChevronRight} onClick={() => void navigate('/me/certificates/next-contract')} data-testid="me-leave-docs-link">
            {t('leave.docsLink')}
          </Button>
        </div>
      </section>
    </Card>
  )
}
