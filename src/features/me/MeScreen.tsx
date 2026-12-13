import { Trans, useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useSettings } from '@/app/providers'
import { KeyValue, ListGroup, ListItem, MaskedValue, Numeral, ProgressBar, StatusChip } from '@/design/components'
import { Lock } from '@/design/icons'
import { formatYmd } from '@/lib/dates'
import { contractSummary } from '@/features/home/dashboard'
import { CertificatesSummaryCard } from '@/features/certificates'
import { ExportsCard } from '@/features/exports'
import { CurrentBadge } from '@/features/ship/CurrentBadge'

import { currentContract, leavePlanFor, leaveSummary, serviceView } from './contract'
import { Avatar } from './ProfilePhoto'
import { CallLink, HubCard, NoProfile, SectionPage } from './ui'
import { useMe } from './useMeData'

/**
 * Me hub (`/me`). Phone: the cards in the brief's order (profile, certificates, sea service,
 * contract and home leave, next of kin, employers, bank, sizes, exports), then Security. Tablet:
 * the same cards in the detail panel beside the sections list, two columns when there is room.
 */
export default function MeScreen() {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const { settings } = useSettings()
  const { data, today, language } = useMe()
  const { person, profile } = data
  const open = (path: string) => () => void navigate(path)

  if (!person) {
    return (
      <SectionPage testId="me-hub">
        <NoProfile onStart={open('/onboarding')} />
      </SectionPage>
    )
  }

  const notSet = t('notSet')
  const { totals } = serviceView(data, today, settings.seaService)
  const contract = currentContract(data)
  const summary = contract ? contractSummary(contract.assignment, today) : null
  const plan = leavePlanFor(data.leavePlans, contract?.assignment.id ?? null)
  const leave = plan || contract ? leaveSummary(plan, contract?.assignment.plannedSignOffDate ?? null, today) : null
  const primaryKin = data.kin[0] ?? null
  const agency = data.employers.find((e) => e.kind === 'agency') ?? null
  const principal = data.employers.find((e) => e.kind === 'principal') ?? null
  const bank = data.bank[0] ?? null
  const recordCount = data.assignments.length + data.entries.length

  return (
    <SectionPage testId="me-hub" className="@container">
      <div className="grid grid-cols-1 gap-4 @min-[720px]:grid-cols-2 medium:gap-5">
        <HubCard id="me-hub-profile" title={t('profile.title')} openLabel={t('hub.openProfile')} onOpen={open('/me/profile')} data-testid="me-profile">
          <div className="flex items-center gap-4">
            <Avatar attachmentId={profile?.photoAttachmentId ?? null} size={56} />
            <div className="min-w-0">
              <p className="text-body-lg font-strong break-words text-text" data-testid="me-hub-name">
                {person.fullName || t('profile.noName')}
              </p>
              <p className="text-body text-text-muted">{person.rank || notSet}</p>
              {profile?.nationality ? <p className="text-body text-text-muted">{profile.nationality}</p> : null}
            </div>
          </div>
        </HubCard>

        <CertificatesSummaryCard personId={person.id} />

        {/* The Phase 1 Readout: label, value + unit on one baseline, ledger line, then the meta. */}
        <HubCard
          id="me-hub-service"
          title={t('service.title')}
          trailing={totals.overlaps.length > 0 ? <StatusChip kind="due" size="sm" label={t('service.overlapShort')} /> : undefined}
          openLabel={t('hub.openService')} onOpen={open('/me/sea-service')} data-testid="me-service">
          <div data-testid="me-service-readout" className="flex flex-col">
            <span className="text-label font-strong text-text-muted">{t('service.total')}</span>
            <Numeral data-testid="me-service-total" size="xl" value={totals.totalDays} qualifier={t('service.totalUnit')} className="mt-1" />
            <div aria-hidden className="my-2 h-px bg-divider" />
            <p className="text-caption text-text-muted">{recordCount === 0 ? t('service.emptyBody') : t('service.totalMeta', { count: recordCount })}</p>
          </div>
          {totals.target ? (
            <ProgressBar
              label={t('target.progress')}
              value={totals.target.countedDays}
              max={Math.max(1, totals.target.targetDays)}
              valueText={t('target.remainingShort', { count: totals.target.remainingDays })}
            />
          ) : null}
        </HubCard>

        <HubCard id="me-hub-contract" title={t('hub.contractTitle')} openLabel={t('hub.openContract')} onOpen={open('/me/contract')} data-testid="me-hub-contract">
          {contract && summary ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-body-lg font-strong text-text">{contract.ship?.name || t('service.unknownShip')}</span>
                <CurrentBadge label={t('service.current')} />
              </div>
              {summary.daysRemaining !== null ? (
                <Numeral size="l" value={Math.abs(summary.daysRemaining)} qualifier={summary.daysRemaining < 0 ? t('contract.daysOver') : t('contract.daysLeft')} />
              ) : (
                <p className="text-body text-text-muted">{t('contract.noPlanned')}</p>
              )}
              {summary.totalDays !== null && summary.contractDay !== null ? (
                <p className="text-label text-text-muted" data-testid="me-hub-contract-day">
                  <Trans t={t} i18nKey="contract.dayOf" values={{ day: summary.contractDay, total: summary.totalDays }} components={{ n: <span className="numerals text-numeral-fg" /> }} />
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-body text-text-muted">{t('contract.none')}</p>
          )}
          {leave?.documentsCheckDate && plan?.targetJoiningDate ? (
            <KeyValue
              layout="inline"
              rows={[
                { label: t('leave.remaining'), value: leave.daysRemaining === null ? '' : t('leave.daysValue', { count: leave.daysRemaining }), numeric: true },
                { label: t('leave.joining'), value: formatYmd(plan.targetJoiningDate, language), numeric: true },
              ]}
              emptyText={notSet}
            />
          ) : null}
        </HubCard>

        <HubCard id="me-hub-kin" title={t('nextOfKin.title')} openLabel={t('hub.openKin')} onOpen={open('/me/next-of-kin')} data-testid="me-hub-kin">
          {primaryKin ? (
            <div className="flex flex-col gap-2">
              <p className="text-body-lg font-strong break-words text-text">{primaryKin.name || t('nextOfKin.noName')}</p>
              {primaryKin.relationship ? <p className="text-body text-text-muted">{primaryKin.relationship}</p> : null}
              {primaryKin.phone ? (
                <div>
                  <CallLink phone={primaryKin.phone} label={t('nextOfKin.call', { name: primaryKin.name || t('nextOfKin.noName'), phone: primaryKin.phone })} />
                </div>
              ) : null}
              {data.kin.length > 1 ? <p className="text-label text-text-muted">{t('nextOfKin.more', { count: data.kin.length - 1 })}</p> : null}
            </div>
          ) : (
            <p className="text-body text-text-muted">{t('nextOfKin.emptyShort')}</p>
          )}
        </HubCard>

        <HubCard id="me-hub-employers" title={t('employers.title')} openLabel={t('hub.openEmployers')} onOpen={open('/me/employers')} data-testid="me-hub-employers">
          <KeyValue
            layout="stacked"
            rows={[
              { label: t('employers.agency'), value: agency?.name ?? '' },
              { label: t('employers.principal'), value: principal?.name ?? '' },
            ]}
            emptyText={notSet}
          />
        </HubCard>

        <HubCard id="me-hub-bank" title={t('bank.title')} openLabel={t('hub.openBank')} onOpen={open('/me/bank')} data-testid="me-hub-bank">
          {bank ? (
            <div className="flex flex-col gap-1">
              <p className="text-body-lg font-strong break-words text-text">{bank.bankName || t('bank.noName')}</p>
              <MaskedValue value={bank.accountNumber} label={t('bank.accountNumber')} data-testid="me-hub-bank-number" />
            </div>
          ) : (
            <p className="text-body text-text-muted">{t('bank.emptyShort')}</p>
          )}
        </HubCard>

        <HubCard id="me-hub-sizes" title={t('sizes.title')} openLabel={t('hub.openSizes')} onOpen={open('/me/profile#sizes')} data-testid="me-hub-sizes">
          <KeyValue
            layout="inline"
            rows={[
              { label: t('sizes.coverall'), value: profile?.coverallSize ?? '', numeric: true },
              { label: t('sizes.boilersuit'), value: profile?.boilersuitSize ?? '', numeric: true },
              { label: t('sizes.shoe'), value: profile?.shoeSize ?? '', numeric: true },
            ]}
            emptyText={notSet}
          />
        </HubCard>

        <ExportsCard />
      </div>

      <ListGroup label={t('security.title')}>
        <ListItem leadingIcon={Lock} title={t('security.title')} supporting={t('security.supporting')} chevron onSelect={open('/settings/security')} data-testid="me-security" />
      </ListGroup>
    </SectionPage>
  )
}
