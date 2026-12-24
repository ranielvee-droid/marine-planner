import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useDb, useRepos } from '@/app/providers'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import type { AssignmentPatch } from '@/data/repositories'
import { derivePlannedSignOff } from '@/data/repositories/assignments'
import { AutosaveIndicator, Button, Card, CardDescription, CardFooter, CardHeader, CardTitle, SelectField, type SelectOption } from '@/design/components'
import { CalendarDays, LogOut } from '@/design/icons'
import type { ShipAssignment, WatchPattern, WatchSchedule } from '@/domain/types'
import { formatYmdDisplay as formatYmd } from '@/design/dates'

import { AutosaveDate } from './AutosaveDate'
import { AutosaveField } from './AutosaveField'
import { readDateNotBefore, readMonths, readOptionalText, readRank } from './shipForm'

export interface AssignmentCardProps {
  assignment: ShipAssignment
  schedule: WatchSchedule | null
  language: string
  onSaved: (assignment: ShipAssignment) => void
  onScheduleSaved: (schedule: WatchSchedule) => void
  onSignOff: () => void
  delay?: number
}

const PATTERNS: readonly WatchPattern[] = ['4-8', '8-12', '12-4', 'none']

/** The current contract on this ship: rank, dates, length, notes and the watch. Autosaved. */
export function AssignmentCard({ assignment, schedule, language, onSaved, onScheduleSaved, onSignOff, delay }: AssignmentCardProps) {
  const { t } = useTranslation('ship')
  const db = useDb()
  const repos = useRepos()
  const navigate = useNavigate()
  const [watchStatus, setWatchStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const save = useCallback(
    async (patch: AssignmentPatch): Promise<void> => {
      const updated = await repos.assignments.update(db, assignment.id, patch)
      onSaved(updated)
    },
    [db, repos, assignment.id, onSaved],
  )

  const derived = derivePlannedSignOff(assignment.signOnDate, assignment.contractMonths)
  const plannedIsDerived = derived !== null && assignment.plannedSignOffDate === derived

  const applyDerived = async (): Promise<void> => {
    if (!derived) return
    try {
      await save({ plannedSignOffDate: derived })
      void haptics.tap()
    } catch (err) {
      reportError(err, { source: 'ship.assignment' })
      void haptics.error()
    }
  }

  const changeWatch = async (pattern: WatchPattern): Promise<void> => {
    setWatchStatus('saving')
    try {
      onScheduleSaved(
        await repos.watchSchedules.upsert(db, {
          assignmentId: assignment.id,
          pattern,
        }),
      )
      setWatchStatus('saved')
      // The warning before a breach of the rest rules follows the planned watches.
      requestAlertsReschedule(db)
      void haptics.tap()
    } catch (err) {
      reportError(err, { source: 'ship.watch' })
      setWatchStatus('error')
      void haptics.error()
    }
  }

  const currentPattern = schedule?.pattern ?? null
  const patterns = currentPattern === 'custom' ? [...PATTERNS, 'custom' as const] : PATTERNS
  const watchOptions: SelectOption<WatchPattern>[] = patterns.map((p) => ({
    value: p,
    label: t(`assignment.watchOptions.${p}`),
    description: t(`assignment.watchTimes.${p}`),
  }))
  const plannedCheck = readDateNotBefore(assignment.signOnDate, 'plannedBeforeSignOn')(assignment.plannedSignOffDate ?? '')
  const common = {
    delay,
    formatError: (key: string) => t(`errors.${key}`),
    source: 'ship.assignment',
  }

  return (
    <Card as="section" aria-labelledby="ship-assignment-title" className="@container/card" data-testid="ship-assignment">
      <CardHeader>
        <CardTitle id="ship-assignment-title" as="h2">
          {t('assignment.title')}
        </CardTitle>
        <CardDescription>{t('assignment.descriptionCurrent')}</CardDescription>
      </CardHeader>
      <div className="mt-4 grid grid-cols-1 gap-4 @min-[34rem]/card:grid-cols-2">
        <AutosaveField
          {...common}
          label={t('assignment.rank')}
          autoComplete="off"
          initial={assignment.rank}
          parse={readRank}
          save={(rank) => save({ rank })}
          data-testid="ship-field-rank"
        />
        <SelectField<WatchPattern>
          label={t('assignment.watch')}
          sheetTitle={t('assignment.watchSheet')}
          hint={t('assignment.watchHint')}
          options={watchOptions}
          value={currentPattern}
          onChange={(p) => void changeWatch(p)}
          autosave={<AutosaveIndicator status={watchStatus} onRetry={currentPattern ? () => void changeWatch(currentPattern) : undefined} />}
        />
        <AutosaveDate
          label={t('assignment.signOn')}
          stored={assignment.signOnDate}
          quick={['today']}
          clearable
          save={(signOnDate) => save({ signOnDate })}
          source={common.source}
          data-testid="ship-field-signOn"
        />
        <AutosaveField
          {...common}
          label={t('assignment.months')}
          numeric
          inputMode="numeric"
          suffix={t('assignment.monthsUnit')}
          autoComplete="off"
          initial={assignment.contractMonths === null ? '' : String(assignment.contractMonths)}
          parse={readMonths}
          save={(contractMonths) => save({ contractMonths })}
          data-testid="ship-field-months"
        />
        <div className="flex flex-col gap-1">
          <AutosaveDate
            label={t('assignment.planned')}
            hint={assignment.plannedSignOffDate ? (plannedIsDerived ? t('assignment.plannedDerived') : t('assignment.plannedManual')) : undefined}
            error={plannedCheck.ok ? undefined : t(`errors.${plannedCheck.error}`)}
            stored={assignment.plannedSignOffDate}
            min={assignment.signOnDate ?? undefined}
            defaultPickerDate={derived ?? undefined}
            clearable
            save={(plannedSignOffDate) => save({ plannedSignOffDate })}
            source={common.source}
            data-testid="ship-field-planned"
          />
          {derived && !plannedIsDerived ? (
            <div>
              <Button variant="ghost" flush onClick={() => void applyDerived()} data-testid="ship-use-derived">
                {t('assignment.useDerived', {
                  date: formatYmd(derived, language),
                })}
              </Button>
            </div>
          ) : null}
        </div>
        <AutosaveField
          {...common}
          label={t('assignment.notes')}
          placeholder={t('assignment.notesPlaceholder')}
          enterKeyHint="done"
          autoComplete="off"
          initial={assignment.notes ?? ''}
          parse={readOptionalText(4000)}
          save={(notes) => save({ notes })}
          data-testid="ship-field-notes"
        />
      </div>
      <CardFooter className="flex-col items-start gap-1">
        <Button variant="secondary" leadingIcon={LogOut} onClick={onSignOff} data-testid="ship-sign-off">
          {t('assignment.signOff')}
        </Button>
        <Button variant="ghost" flush leadingIcon={CalendarDays} onClick={() => void navigate('/me/contract')} data-testid="ship-open-tracker">
          {t('assignment.tracker')}
        </Button>
      </CardFooter>
    </Card>
  )
}
