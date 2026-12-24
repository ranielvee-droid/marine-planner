import { Trans, useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useSettings } from '@/app/providers'
import { Figures, HeroCard, KeyValue, ListGroup, ListItem, Numeral, ProgressBar, Readout, StatusChip, Tag, TAG_ICONS } from '@/design/components'
import { cn } from '@/design/cn'
import { formatYmdDisplay } from '@/design/dates'
import { Banknote, Building2, CalendarDays, ChevronRight, ICON_SIZES, ICON_STROKE, Lock, ShipWheel, Shirt, Smartphone, Users } from '@/design/icons'
import { lastCharacters } from '@/design/mask'
import { contractSummary } from '@/features/home/dashboard'
import { CertificatesSummaryCard } from '@/features/certificates'
import { ExportsCard } from '@/features/exports'

import { currentContract, leavePlanFor, leaveSummary, serviceView } from './contract'
import { Avatar } from './ProfilePhoto'
import { HubCard, NoProfile, SectionPage } from './ui'
import { useMe } from './useMeData'

/**
 * The account number on a hub card: static `•••• 6789` (the card is one target, so no eye button here;
 * the Bank screen reveals it). Screen readers hear "Account number ending 6789".
 */
function MaskedLine({ value, label }: { value: string | null | undefined; label: string }) {
  const { t } = useTranslation('me')
  const text = value?.trim() ?? ''
  if (!text) return <p className="text-body text-text-muted">{t('notSet')}</p>
  const tail = lastCharacters(text, 4)
  return (
    <p className="text-body text-text" data-testid="me-hub-bank-number">
      <span aria-hidden className="numerals">
        {tail ? `•••• ${tail}` : '••••'}
      </span>
      <span className="visually-hidden">{tail ? t('bank.endsIn', { label, last: tail }) : t('bank.maskedOnly', { label })}</span>
    </p>
  )
}

/**
 * Me hub (`/me`). Phone: the profile on the blue card, then the cards in the brief's order (certificates, sea service,
 * contract and home leave, next of kin, employers, bank, sizes, exports), then Security. Tablet:
 * the same cards in the detail panel beside the sections list, two columns when there is room.
 */
export default function MeScreen() {
  const { t } = useTranslation('me')
  const navigate = useNavigate()
  const { settings } = useSettings()
  const { data, today, language, besideList } = useMe()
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
    <SectionPage testId="me-hub" variant="dashboard" className="@container">
      {/* Cards size to their content (start-aligned rows). One column under 720 dp of panel, so a title
          such as "Contract and home leave" never wraps beside its chevron; three on a wide panel. */}
      <div className="grid auto-rows-min grid-cols-1 items-start gap-4 @min-[720px]:grid-cols-2 @min-[1120px]:grid-cols-3 medium:gap-5">
        <HeroCard onOpen={open('/me/profile')} aria-labelledby="me-hub-profile-title" aria-describedby="me-hub-profile-body" data-testid="me-profile">
          <h2 id="me-hub-profile-title" className="visually-hidden">
            {t('profile.title')}
          </h2>
          <div id="me-hub-profile-body" className="flex items-center gap-4">
            <span className="shrink-0 rounded-full border-[3px] border-hero-track">
              <Avatar attachmentId={profile?.photoAttachmentId ?? null} size={72} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-title font-figure-display break-words" data-testid="me-hub-name">
                {person.fullName || t('profile.noName')}
              </p>
              <p className="text-body text-on-hero-muted">{person.rank || notSet}</p>
              {profile?.nationality ? <p className="text-body text-on-hero-muted">{profile.nationality}</p> : null}
            </div>
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-accent">
              <ChevronRight size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
            </span>
          </div>
        </HeroCard>

        <CertificatesSummaryCard personId={person.id} />

        {/* The kit Readout: value + unit on one baseline, then the label and the meta under it. */}
        <HubCard
          id="me-hub-service"
          title={t('service.title')}
          icon={ShipWheel}
          iconTone="teal"
          trailing={totals.overlaps.length > 0 ? <StatusChip kind="due" size="sm" label={t('service.overlapShort')} /> : undefined}
          onOpen={open('/me/sea-service')}
          data-testid="me-service"
        >
          <div data-testid="me-service-readout">
            <Readout
              data-testid="me-service-total"
              value={totals.totalDays}
              qualifier={t('service.totalUnit')}
              label={t('service.total')}
              meta={recordCount === 0 ? t('service.emptyBody') : t('service.totalMeta', { count: recordCount })}
            />
          </div>
          {totals.target ? (
            <ProgressBar
              label={t('target.progress')}
              value={totals.target.countedDays}
              max={Math.max(1, totals.target.targetDays)}
              tone={totals.target.reached ? 'ok' : 'accent'}
              valueText={t('target.remainingShort', { count: totals.target.remainingDays })}
            />
          ) : null}
        </HubCard>

        <HubCard id="me-hub-contract" title={t('hub.contractTitle')} icon={CalendarDays} iconTone="navy" onOpen={open('/me/contract')} data-testid="me-hub-contract">
          {contract && summary ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-body-lg font-strong text-text">{contract.ship?.name || t('service.unknownShip')}</span>
                <Tag icon={TAG_ICONS.current} size="sm" label={t('service.current')} data-testid="current-badge" />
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
              width="full"
              rows={[
                { label: t('leave.remaining'), value: leave.daysRemaining === null ? '' : <Figures text={t('leave.daysValue', { count: leave.daysRemaining })} /> },
                { label: t('leave.joining'), value: formatYmdDisplay(plan.targetJoiningDate, language), numeric: true },
              ]}
              emptyText={notSet}
            />
          ) : null}
        </HubCard>

        <HubCard id="me-hub-kin" title={t('nextOfKin.title')} icon={Users} iconTone="azure" onOpen={open('/me/next-of-kin')} data-testid="me-hub-kin">
          {primaryKin ? (
            <div className="flex flex-col gap-1">
              <p className="text-body-lg font-strong break-words text-text">{primaryKin.name || t('nextOfKin.noName')}</p>
              {primaryKin.relationship ? <p className="text-body text-text-muted">{primaryKin.relationship}</p> : null}
              {primaryKin.phone ? (
                <p className="mt-1 flex items-center gap-2 text-body text-text" data-testid="me-hub-kin-phone">
                  <Smartphone aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
                  <span className="numerals break-all">{primaryKin.phone}</span>
                </p>
              ) : null}
              {data.kin.length > 1 ? <p className="mt-1 text-label text-text-muted">{t('nextOfKin.more', { count: data.kin.length - 1 })}</p> : null}
            </div>
          ) : (
            <p className="text-body text-text-muted">{t('nextOfKin.emptyShort')}</p>
          )}
        </HubCard>

        <HubCard id="me-hub-employers" title={t('employers.title')} icon={Building2} iconTone="indigo" onOpen={open('/me/employers')} data-testid="me-hub-employers">
          {/* Label above value at every width: a hub column can be 340 dp beside the sections list. */}
          <dl className="m-0 flex flex-col gap-3">
            {[
              { label: t('employers.agency'), value: agency?.name },
              { label: t('employers.principal'), value: principal?.name },
            ].map((row) => (
              <div key={row.label}>
                <dt className="text-label font-strong text-text-muted">{row.label}</dt>
                <dd className={cn('m-0 text-body break-words', row.value ? 'text-text' : 'text-text-muted')}>{row.value || notSet}</dd>
              </div>
            ))}
          </dl>
        </HubCard>

        <HubCard id="me-hub-bank" title={t('bank.title')} icon={Banknote} iconTone="teal" onOpen={open('/me/bank')} data-testid="me-hub-bank">
          {bank ? (
            <div className="flex flex-col gap-1">
              <p className="text-body-lg font-strong break-words text-text">{bank.bankName || t('bank.noName')}</p>
              <MaskedLine value={bank.accountNumber} label={t('bank.accountNumber')} />
            </div>
          ) : (
            <p className="text-body text-text-muted">{t('bank.emptyShort')}</p>
          )}
        </HubCard>

        <HubCard id="me-hub-sizes" title={t('sizes.title')} icon={Shirt} iconTone="navy" onOpen={open('/me/profile#sizes')} data-testid="me-hub-sizes">
          <KeyValue
            layout="inline"
            width="full"
            rows={[
              { label: t('sizes.coverall'), value: profile?.coverallSize ?? '', numeric: true },
              { label: t('sizes.boilersuit'), value: profile?.boilersuitSize ?? '', numeric: true },
              { label: t('sizes.shoe'), value: profile?.shoeSize ?? '', numeric: true },
            ]}
            emptyText={notSet}
          />
        </HubCard>

        <ExportsCard />

        {/* Beside the sections list (tablets) Security is already a row there, so it is not repeated as an
            orphan card. On phone it closes the hub as a full-width row (final review #8). */}
        {besideList ? null : (
          <ListGroup variant="rows" label={t('security.title')} className="col-span-full">
            <ListItem leadingIcon={Lock} iconTone="indigo" title={t('security.title')} supporting={t('security.supporting')} chevron onSelect={open('/settings/security')} data-testid="me-security" />
          </ListGroup>
        )}
      </div>
    </SectionPage>
  )
}
