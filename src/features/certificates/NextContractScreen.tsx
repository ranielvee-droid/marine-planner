import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { Button, Card, CardHeader, CardTitle, Figures, InlineNotice, ListGroup, ListItem, PageContainer, PillGroup, Skeleton, StatusChip } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { ArrowLeft, ChevronRight, ICON_SIZES, ICON_STROKE, RotateCcw } from '@/design/icons'
import { certificateTypeLabel } from '@/domain/certificatePresets'

import { CATEGORY_ICONS } from './categoryIcons'
import { type CheckBasis, checkDate, nextContractIssues, resolveBasis, useNextContractData } from './nextContract'
import { ExpiryLine, FigureLine, WorkflowTag } from './parts'
import { useStatusContext } from './useRegisterData'

/**
 * The next-contract check: every current document against the date it must last until (the planned
 * sign-off on board, the next joining date at home; the officer can switch). Lists what fails, each row
 * with its own date and a placard that carries the comparison ("117 days short"), and what is already
 * in renewal or with the agency.
 */
export default function NextContractScreen() {
  const { t, i18n } = useTranslation('certificates')
  const { today } = useStatusContext()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { load, reload } = useNextContractData(today)
  const label = (cert: Parameters<typeof certificateTypeLabel>[0]): string => certificateTypeLabel(cert, (k) => t(k))

  if (load.state === 'loading') {
    return (
      <PageContainer className="flex flex-col gap-4" aria-hidden data-testid="next-loading">
        <Skeleton height={48} width="60%" />
        <Skeleton height={120} />
      </PageContainer>
    )
  }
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

  const { certificates, dates } = load.data
  const basis = resolveBasis(params.get('basis'), dates)
  const until = checkDate(basis, dates)
  const issues = nextContractIssues(certificates, until, today)
  const inProgress = certificates.filter((c) => c.workflow !== 'none')
  const dateText = until ? formatYmdDisplay(until, i18n.language) : ''
  const setBasis = (next: CheckBasis): void => {
    const p = new URLSearchParams(params)
    p.set('basis', next)
    void navigate({ search: `?${p.toString()}` }, { replace: true })
  }
  const basisOptions = (['signoff', 'joining'] as const).filter((b) => (b === 'signoff' ? dates.signOff : dates.joining))

  return (
    <PageContainer className="flex flex-col gap-4 medium:gap-5" data-testid="next-contract">
      <p className="max-w-[68ch] text-body text-text-muted">{t('nextCheck.intro')}</p>

      <Card as="section" aria-labelledby="next-basis-title" className="flex flex-col gap-3">
        <CardHeader>
          <CardTitle id="next-basis-title" as="h2">
            {t('nextCheck.basis')}
          </CardTitle>
        </CardHeader>
        {basisOptions.length > 0 && basis ? (
          <>
            <PillGroup<CheckBasis>
              label={t('nextCheck.basis')}
              options={basisOptions.map((b) => ({ value: b, label: b === 'signoff' ? t('nextCheck.signOff') : t('nextCheck.joining') }))}
              value={basis}
              onChange={setBasis}
              testId="next-basis"
            />
            {!dates.signOff ? <p className="text-label text-text-muted">{t('nextCheck.signOffUnavailable')}</p> : null}
            {!dates.joining ? <p className="text-label text-text-muted">{t('nextCheck.joiningUnavailable')}</p> : null}
            <div className="flex flex-col gap-0.5 border-t border-divider pt-3">
              <span className="text-label font-strong text-text-muted">{t('nextCheck.until')}</span>
              <span className="numerals text-numeral-m text-numeral-fg" data-testid="next-until">
                {dateText}
              </span>
            </div>
          </>
        ) : (
          <InlineNotice kind="info" title={t('nextCheck.noDate')}>
            {t('nextCheck.noDateBody')}
          </InlineNotice>
        )}
      </Card>

      {until ? (
        <Card as="section" aria-labelledby="next-result-title" className="flex flex-col gap-3" data-testid="next-result" data-failing={issues.length}>
          <div className="flex flex-col gap-2">
            {issues.length === 0 ? (
              <StatusChip kind="ok" size="lg" label={t('nextCheck.ok')} className="self-start" data-testid="next-ok" />
            ) : (
              <StatusChip kind="overdue" tone="solid" size="lg" label={t('nextCheck.failing')} className="self-start" />
            )}
            <h2 id="next-result-title" className="text-title font-strong text-balance text-text">
              {issues.length === 0 ? t('nextCheck.okTitle', { date: dateText }) : t('nextCheck.failTitle', { count: issues.length, date: dateText })}
            </h2>
            {issues.length === 0 ? <p className="text-body text-text-muted">{t('nextCheck.okBody')}</p> : null}
          </div>
          {issues.length > 0 ? (
            <ListGroup variant="plain" label={t('nextCheck.failing')} className="-mx-4 medium:-mx-5" inset={false}>
              {issues.map((issue) => {
                const c = issue.certificate
                const Icon = CATEGORY_ICONS[c.category]
                const date = issue.dueDate ? <Figures text={formatYmdDisplay(issue.dueDate, i18n.language)} className="whitespace-nowrap" /> : null
                const chip =
                  issue.reason === 'expired'
                    ? { kind: 'overdue' as const, label: t('status.expired') }
                    : issue.reason === 'missing_date'
                      ? { kind: 'neutral' as const, label: t('statusWord.missing') }
                      : { kind: 'due' as const, label: issue.daysShort !== null && issue.daysShort > 0 ? t('nextCheck.daysShort', { count: issue.daysShort }) : t('nextCheck.fail') }
                return (
                  <li key={c.id} className="list-none" data-testid="next-issue">
                    <Link
                      to={`/me/certificates/${encodeURIComponent(c.id)}`}
                      className="flex min-h-18 items-center gap-3 px-4 py-3 text-left transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed medium:px-5"
                    >
                      <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
                      <span className="@container/row min-w-0 flex-1">
                        <span className="grid grid-cols-1 gap-y-1 @min-[20rem]/row:grid-cols-[minmax(0,1fr)_auto] @min-[20rem]/row:gap-x-3">
                          <span className="min-w-0 text-body-lg font-strong break-words text-text">{label(c)}</span>
                          <span className="flex items-start @min-[20rem]/row:justify-end @min-[20rem]/row:pt-0.5">
                            <StatusChip size="sm" kind={chip.kind} label={chip.label} data-testid="next-issue-chip" />
                          </span>
                          <span className="block text-body text-text @min-[20rem]/row:col-span-2" data-testid="next-issue-date">
                            {issue.reason === 'missing_date' || !date ? (
                              t('nextContract.missing_date')
                            ) : (
                              <FigureLine
                                i18nKey={issue.dueKind === 'revalidation' ? (issue.reason === 'expired' ? 'nextCheck.revalidationWasDue' : 'nextCheck.revalidationDue') : issue.reason === 'expired' ? 'list.expiredOn' : 'list.expiresOn'}
                                figure={date}
                              />
                            )}
                          </span>
                          {issue.reason === 'six_month_rule' || c.workflow !== 'none' ? (
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 @min-[20rem]/row:col-span-2">
                              {issue.reason === 'six_month_rule' ? <span className="text-label text-text-muted">{t('nextCheck.sixMonthNote')}</span> : null}
                              <WorkflowTag workflow={c.workflow} size="sm" />
                            </span>
                          ) : null}
                        </span>
                      </span>
                      <ChevronRight aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint" />
                    </Link>
                  </li>
                )
              })}
            </ListGroup>
          ) : null}
        </Card>
      ) : null}

      {/* A list earns the raised surface; with nothing in progress it is one flat note. */}
      <Card as="section" variant={inProgress.length === 0 ? 'flat' : 'raised'} aria-labelledby="next-progress-title" className="flex flex-col gap-3" data-testid="next-in-progress">
        <CardHeader>
          <CardTitle id="next-progress-title" as="h2">
            {t('nextCheck.inProgress')}
          </CardTitle>
        </CardHeader>
        {inProgress.length === 0 ? (
          <p className="text-body text-text-muted">{t('nextCheck.inProgressEmpty')}</p>
        ) : (
          <ListGroup variant="plain" label={t('nextCheck.inProgress')} className="-mx-4 medium:-mx-5">
            {inProgress.map((c) => (
              <ListItem
                key={c.id}
                leadingIcon={CATEGORY_ICONS[c.category]}
                title={label(c)}
                supporting={<ExpiryLine cert={c} today={today} />}
                trailing={<WorkflowTag workflow={c.workflow} size="sm" />}
                chevron
                onSelect={() => void navigate(`/me/certificates/${encodeURIComponent(c.id)}`)}
              />
            ))}
          </ListGroup>
        )}
      </Card>

      <div>
        <Button variant="secondary" leadingIcon={ArrowLeft} onClick={() => void navigate('/me/certificates')} data-testid="next-open-register">
          {t('nextCheck.openRegister')}
        </Button>
      </div>
    </PageContainer>
  )
}
