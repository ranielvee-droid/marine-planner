import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useRepos, useSettings } from '@/app/providers'
import { PanelLayout } from '@/app/shell/PanelLayout'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import {
  AutosaveIndicator,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  InlineNotice,
  ListGroup,
  ListItem,
  Numeral,
  SectionHeader,
  SelectField,
  Skeleton,
  StatusChip,
  toast,
} from '@/design/components'
import { Anchor, ICON_SIZES, ICON_STROKE, IdCard, Lock, RotateCcw, Ship as ShipIcon, UserRound } from '@/design/icons'
import type { Person, Ship, ShipAssignment } from '@/domain/types'
import { SUPPORTED_LANGUAGES, type LanguageCode } from '@/i18n'
import { formatYmd, todayYmd } from '@/lib/dates'
import { AutosaveField, type FieldParse } from '@/features/ship/AutosaveField'
import { CurrentBadge } from '@/features/ship/CurrentBadge'

import { DateRange } from './DateRange'
import { assignmentSpan, totalServiceDays } from './seaService'

interface MeData {
  person: Person | null
  assignments: ShipAssignment[]
  ships: Ship[]
}

type MeLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: MeData }

const readText =
  (max: number): FieldParse<string> =>
  (raw) => {
    const v = raw.trim()
    return v.length > max ? { ok: false, error: 'tooLong' } : { ok: true, value: v }
  }

export interface MeScreenProps {
  autosaveDelay?: number
}

/**
 * Me tab: sea service (read first), profile basics, the way to Security, and the Phase 2 placeholder
 * last. Phone stacks service above the profile; tablets show service in the detail panel. Rendered
 * inside the shell's MeGate.
 */
export default function MeScreen({ autosaveDelay }: MeScreenProps = {}) {
  const { t, i18n } = useTranslation('me')
  const db = useDb()
  const repos = useRepos()
  const { settings, setSetting } = useSettings()
  const navigate = useNavigate()
  const [version, setVersion] = useState(0)
  const [load, setLoad] = useState<MeLoad>({ state: 'loading' })
  const [languageStatus, setLanguageStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const language = i18n.language
  const today = todayYmd(settings.time.zoneOffsetMinutes)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [person, ships] = await Promise.all([repos.persons.first(db), repos.ships.list(db)])
        const assignments = person ? await repos.assignments.listForPerson(db, person.id) : []
        if (alive) setLoad({ state: 'ready', data: { person, assignments, ships } })
      } catch (err) {
        reportError(err, { source: 'me.load' })
        if (alive) setLoad({ state: 'error' })
      }
    })()
    return () => {
      alive = false
    }
  }, [db, repos, version])

  const savePerson = useCallback(
    async (id: string, patch: { fullName?: string; rank?: string }): Promise<void> => {
      await repos.persons.update(db, id, patch)
    },
    [db, repos],
  )

  const changeLanguage = async (code: LanguageCode): Promise<void> => {
    setLanguageStatus('saving')
    try {
      await setSetting('language', code)
      setLanguageStatus('saved')
      void haptics.tap()
    } catch (err) {
      reportError(err, { source: 'me.language' })
      setLanguageStatus('error')
      void haptics.error()
      toast({ message: t('profile.languageFailed'), kind: 'error' })
    }
  }

  if (load.state === 'loading') {
    return (
      <div className="flex flex-col gap-4 p-4 medium:p-6" aria-hidden data-testid="me-loading">
        <Card className="flex flex-col gap-4">
          <Skeleton width="30%" height={28} />
          <Skeleton height={56} />
          <Skeleton height={56} />
        </Card>
      </div>
    )
  }
  if (load.state === 'error') {
    return (
      <div className="p-4 medium:p-6">
        <InlineNotice
          kind="error"
          action={
            <Button variant="ghost" leadingIcon={RotateCcw} onClick={() => setVersion((v) => v + 1)}>
              {t('retry')}
            </Button>
          }
        >
          {t('loadError')}
        </InlineNotice>
      </div>
    )
  }

  const { person, assignments, ships } = load.data
  const languageOptions = SUPPORTED_LANGUAGES.map((l) => ({ value: l.code, label: t(`common:language.${l.code}`) }))
  const common = { delay: autosaveDelay, source: 'me.profile', formatError: (key: string) => t(`profile.${key}`) }

  const profile = person ? (
    <Card as="section" aria-labelledby="me-profile-title" data-testid="me-profile">
      <CardHeader>
        <CardTitle id="me-profile-title" as="h2">
          {t('profile.title')}
        </CardTitle>
        <CardDescription>{t('profile.description')}</CardDescription>
      </CardHeader>
      <div className="mt-4 flex flex-col gap-4">
        <AutosaveField
          {...common}
          label={t('profile.fullName')}
          autoComplete="name"
          initial={person.fullName}
          parse={readText(200)}
          save={(fullName) => savePerson(person.id, { fullName })}
          data-testid="me-field-name"
        />
        <AutosaveField
          {...common}
          label={t('profile.rank')}
          placeholder={t('profile.rankPlaceholder')}
          enterKeyHint="done"
          autoComplete="off"
          initial={person.rank}
          parse={readText(100)}
          save={(rank) => savePerson(person.id, { rank })}
          data-testid="me-field-rank"
        />
        <SelectField<LanguageCode>
          label={t('profile.language')}
          sheetTitle={t('profile.languageSheet')}
          options={languageOptions}
          value={settings.language}
          onChange={(code) => void changeLanguage(code)}
          autosave={<AutosaveIndicator status={languageStatus} />}
        />
      </div>
    </Card>
  ) : (
    <Card as="section">
      <EmptyState
        className="py-4"
        icon={UserRound}
        title={t('noProfile.title')}
        body={t('noProfile.body')}
        action={
          <Button variant="tonal" onClick={() => void navigate('/onboarding')}>
            {t('noProfile.action')}
          </Button>
        }
      />
    </Card>
  )

  const left = (
    <div className="flex flex-col gap-4 p-4 medium:gap-5 medium:p-6">
      {profile}
      <ListGroup label={t('security.title')}>
        <ListItem
          leadingIcon={Lock}
          title={t('security.title')}
          supporting={t('security.supporting')}
          chevron
          onSelect={() => void navigate('/settings/security')}
          data-testid="me-security"
        />
      </ListGroup>
      <Card as="section" aria-labelledby="me-personal-title" data-testid="me-personal">
        <CardHeader>
          <CardTitle id="me-personal-title" as="h2">
            {t('personal.title')}
          </CardTitle>
          <StatusChip kind="neutral" size="sm" label={t('personal.badge')} className="mt-2" />
        </CardHeader>
        <div className="mt-3 flex items-start gap-3">
          <IdCard aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-text-faint" />
          <p className="text-body text-text-muted">{t('personal.body')}</p>
        </div>
      </Card>
    </div>
  )

  const shipName = (id: string): string => ships.find((s) => s.id === id)?.name ?? t('service.unknownShip')
  const total = totalServiceDays(assignments, today)

  const service = (
    <section aria-labelledby="me-service-title" className="flex flex-col gap-3 p-4 medium:p-6" data-testid="me-service">
      <SectionHeader as="h2" title={<span id="me-service-title">{t('service.title')}</span>} description={t('service.description')} />
      {assignments.length === 0 ? (
        <Card>
          <EmptyState
            className="py-4"
            icon={ShipIcon}
            title={t('service.emptyTitle')}
            body={t('service.emptyBody')}
            action={
              <Button variant="tonal" leadingIcon={ShipIcon} onClick={() => void navigate('/ship')}>
                {t('service.emptyAction')}
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          {/* The Readout: label, value + qualifier on one baseline, ledger line, then the meta. */}
          <Card as="div" data-testid="me-service-readout" className="flex flex-col">
            <span className="text-label font-strong text-text-muted">{t('service.total')}</span>
            <Numeral data-testid="me-service-total" size="xl" value={total} qualifier={t('service.totalUnit')} className="mt-1" />
            <div aria-hidden className="my-2 h-px bg-divider" />
            <p className="text-caption text-text-muted">{t('service.totalMeta', { count: assignments.length })}</p>
          </Card>
          <ListGroup label={t('service.title')} data-testid="me-service-list">
            {assignments.map((a) => {
              const span = assignmentSpan(a, today)
              const from = a.signOnDate ? formatYmd(a.signOnDate, language) : t('notSet')
              const to = a.signOffDate ? formatYmd(a.signOffDate, language) : a.isCurrent ? t('service.now') : t('notSet')
              return (
                <ListItem
                  key={a.id}
                  leadingIcon={Anchor}
                  title={shipName(a.shipId)}
                  supporting={
                    <span className="flex flex-col gap-0.5">
                      <span>{a.rank || t('notSet')}</span>
                      <DateRange from={from} to={to} joiner={t('service.rangeTo')} />
                    </span>
                  }
                  trailing={
                    <span className="flex flex-col items-end gap-1">
                      {span ? (
                        <Numeral size="body" value={t('service.duration', { months: span.months, days: span.remainderDays })} />
                      ) : (
                        <span className="text-label text-text-muted">{t('service.unknownLength')}</span>
                      )}
                      {a.isCurrent ? <CurrentBadge label={t('service.current')} /> : null}
                    </span>
                  }
                />
              )
            })}
          </ListGroup>
        </>
      )}
    </section>
  )

  return <PanelLayout list={left} detail={service} stackOnCompact={['detail', 'list']} />
}
