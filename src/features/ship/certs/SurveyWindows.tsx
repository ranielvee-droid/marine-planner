import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb } from '@/app/providers'
import { requestAlertsReschedule } from '@/data/platform/alertsRescheduler'
import { haptics } from '@/data/platform/haptics'
import { markSurveyWindowDone, setSurveyWindowOverride, updateShipCertificate } from '@/data/repositories'
import { AutosaveIndicator, Button, Card, CardHeader, CardTitle, DateField, InlineNotice, Segmented, Sheet, StatusChip, toast } from '@/design/components'
import { formatYmdDisplay } from '@/design/dates'
import { CalendarDays, ChevronDown, ChevronUp, CircleCheck, RotateCcw } from '@/design/icons'
import type { SurveyWindow } from '@/domain/shipDue'
import { SURVEY_MODES, type ShipCertificate, type SurveyMode, type SurveyWindowOverride, type Ymd } from '@/domain/types'
import { useImmediateSave } from '@/features/certificates/fieldUtils'

import { windowChip } from './model'
import { SavedDate } from './SavedDate'

export interface SurveyWindowsProps {
  cert: ShipCertificate
  windows: SurveyWindow[]
  today: Ymd
  language: string
  onSaved: (cert: ShipCertificate) => void
}

/**
 * The survey arrangement and its windows, year by year: each window open, upcoming, done or missed, with
 * "Mark survey done". The intermediate survey is the 2nd or 3rd annual window. Per-window date changes
 * sit behind "More details" (progressive disclosure, E8). Windows are worked out from the expiry date,
 * so the verify note goes with them.
 */
export function SurveyWindows({ cert, windows, today, language, onSaved }: SurveyWindowsProps) {
  const { t } = useTranslation('ship-checks')
  const { t: tAll } = useTranslation()
  const db = useDb()
  const mode = useImmediateSave('shipCertificates.surveyMode')
  const [more, setMore] = useState(false)
  const [marking, setMarking] = useState<SurveyWindow | null>(null)
  const date = (ymd: string) => formatYmdDisplay(ymd, language)

  const saved = (next: ShipCertificate): void => {
    onSaved(next)
    requestAlertsReschedule(db)
  }
  const override = async (index: number, change: SurveyWindowOverride | null): Promise<void> => {
    saved(await setSurveyWindowOverride(db, cert.id, index, change))
  }

  return (
    <Card as="section" aria-labelledby="survey-title" className="flex flex-col gap-4" data-testid="survey-windows">
      <CardHeader>
        <CardTitle id="survey-title" as="h3">
          {t('certs.survey.title')}
        </CardTitle>
      </CardHeader>

      <div className="flex flex-col gap-1">
        <div className="flex min-h-5 items-end justify-between gap-3">
          <span className="text-label font-strong text-text-muted">{t('certs.survey.mode')}</span>
          <AutosaveIndicator status={mode.status} onRetry={mode.retry} />
        </div>
        <Segmented<SurveyMode>
          label={t('certs.survey.mode')}
          options={SURVEY_MODES.map((m) => ({ value: m, label: tAll(`shipregister:surveyModes.${m}`) }))}
          value={cert.surveyMode}
          fullWidth
          onChange={(surveyMode) => void mode.run(async () => saved(await updateShipCertificate(db, cert.id, { surveyMode, intermediateYear: surveyMode === 'annual_intermediate' ? (cert.intermediateYear ?? 2) : null })))}
        />
      </div>

      {cert.surveyMode === 'annual_intermediate' ? (
        <div className="flex flex-col gap-1" data-testid="survey-intermediate">
          <span className="text-label font-strong text-text-muted">{t('certs.survey.intermediateYear')}</span>
          <Segmented<'2' | '3'>
            label={t('certs.survey.intermediateYear')}
            options={(['2', '3'] as const).map((y) => ({ value: y, label: tAll('shipregister:surveyWindow.year', { index: Number(y) }) }))}
            value={cert.intermediateYear === 3 ? '3' : '2'}
            onChange={(y) => void mode.run(async () => saved(await updateShipCertificate(db, cert.id, { intermediateYear: y === '3' ? 3 : 2 })))}
          />
          <p className="text-label text-text-muted">{t('certs.survey.intermediateHint')}</p>
        </div>
      ) : null}

      {cert.surveyMode === 'none' ? (
        <p className="text-body text-text-muted">{t('certs.survey.none')}</p>
      ) : windows.length === 0 ? (
        <p className="text-body text-text-muted" data-testid="survey-no-windows">
          {t('certs.survey.needDates')}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0" data-testid="survey-window-list">
          {windows.map((w) => {
            const chip = windowChip(w, (k, o) => tAll(k, o ?? {}))
            const kind = w.intermediate ? t('certs.survey.intermediate') : t('certs.survey.annual')
            return (
              <li key={w.index} className="flex flex-col gap-2 border-b border-divider py-3 last:border-b-0" data-testid="survey-window" data-index={w.index} data-status={w.status}>
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0">
                    <p className="text-body-lg font-strong text-text">{t('certs.survey.windowTitle', { index: w.index, kind })}</p>
                    <p className="text-body text-text">
                      <span className="numerals whitespace-nowrap">{date(w.opens)}</span> {t('certs.survey.to')} <span className="numerals whitespace-nowrap">{date(w.closes)}</span>
                    </p>
                    {w.status === 'done' && w.doneDate ? (
                      <p className="text-label text-text-muted">
                        {t('certs.survey.doneOn')} <span className="numerals whitespace-nowrap">{date(w.doneDate)}</span>
                      </p>
                    ) : null}
                  </div>
                  <StatusChip kind={chip.kind} label={chip.label} size="sm" data-testid="survey-window-status" />
                </div>
                {w.status !== 'done' ? (
                  <div>
                    <Button
                      variant={w.status === 'open' || w.status === 'missed' ? 'tonal' : 'ghost'}
                      leadingIcon={CircleCheck}
                      onClick={() => setMarking(w)}
                      className={w.status === 'open' || w.status === 'missed' ? undefined : '-ml-3'}
                      data-testid="survey-mark-done"
                    >
                      {t('certs.survey.markDone')}
                    </Button>
                  </div>
                ) : null}
                {more ? (
                  <div className="mt-1 flex flex-col gap-3 rounded-card border border-border p-3" data-testid="survey-window-more">
                    <p className="text-label text-text-muted">{t('certs.survey.overrideHint')}</p>
                    <div className="grid grid-cols-1 gap-3 expanded:grid-cols-3">
                      {(['anniversary', 'opens', 'closes'] as const).map((field) => (
                        <SavedDate
                          key={`${field}-${w[field]}`}
                          label={t(`certs.survey.${field}`)}
                          value={w[field]}
                          today={today}
                          source={`shipCertificates.window.${field}`}
                          onSave={async (value) => {
                            const current = { ...(cert.windowOverrides[String(w.index)] ?? {}) }
                            if (value) current[field] = value
                            else delete current[field]
                            await override(w.index, Object.keys(current).length > 0 ? current : null)
                          }}
                          testId={`survey-${field}`}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {w.overridden ? (
                        <Button
                          variant="ghost"
                          leadingIcon={RotateCcw}
                          className="-ml-3"
                          onClick={() => {
                            const done = cert.windowOverrides[String(w.index)]?.doneDate
                            void override(w.index, done ? { doneDate: done } : null).catch(() => toast({ message: t('certs.detail.saveFailed'), kind: 'error' }))
                          }}
                        >
                          {t('certs.survey.useWorkedOut')}
                        </Button>
                      ) : null}
                      {w.status === 'done' ? (
                        <Button
                          variant="ghost"
                          className="-ml-3"
                          onClick={() =>
                            void markSurveyWindowDone(db, cert.id, w.index, null)
                              .then(saved)
                              .catch(() => toast({ message: t('certs.detail.saveFailed'), kind: 'error' }))
                          }
                        >
                          {t('certs.survey.clearDone')}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {cert.surveyMode !== 'none' && windows.length > 0 ? (
        <div>
          <Button variant="ghost" leadingIcon={more ? ChevronUp : ChevronDown} aria-expanded={more} onClick={() => setMore((v) => !v)} className="-ml-3" data-testid="survey-more">
            {more ? t('certs.survey.lessDetails') : t('certs.survey.moreDetails')}
          </Button>
        </div>
      ) : null}

      <InlineNotice kind="caution" compact data-testid="survey-verify">
        {tAll('shipregister:verifyNoteSurvey')}
      </InlineNotice>

      <MarkDoneSheet
        key={marking ? `mark-${marking.index}` : 'mark'}
        window={marking}
        today={today}
        onClose={() => setMarking(null)}
        onDone={async (doneDate) => {
          if (!marking) return
          saved(await markSurveyWindowDone(db, cert.id, marking.index, doneDate))
          void haptics.success()
          toast({ message: t('certs.survey.marked'), kind: 'success' })
          setMarking(null)
        }}
      />
    </Card>
  )
}

/** One decision: the date the survey was done (today by default, never in the future). */
function MarkDoneSheet({ window, today, onClose, onDone }: { window: SurveyWindow | null; today: Ymd; onClose: () => void; onDone: (date: Ymd) => Promise<void> }) {
  const { t } = useTranslation('ship-checks')
  const [value, setValue] = useState<Ymd | null>(today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  const submit = async (): Promise<void> => {
    if (!value) {
      setError(t('certs.survey.dateRequired'))
      return
    }
    setBusy(true)
    try {
      await onDone(value)
    } catch {
      void haptics.error()
      setError(t('certs.detail.saveFailed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      open={window !== null}
      onClose={onClose}
      title={t('certs.survey.markTitle', { index: window?.index ?? 1 })}
      description={t('certs.survey.markBody')}
      actions={
        <Button variant="primary" leadingIcon={CalendarDays} loading={busy} onClick={() => void submit()} data-testid="survey-mark-submit">
          {t('certs.survey.markDone')}
        </Button>
      }
    >
      <div data-testid="survey-mark-date">
        <DateField label={t('certs.survey.doneDate')} value={value} required max={today} today={today} quick={['today', 'yesterday']} error={error} onChange={(next) => setValue(next)} />
      </div>
    </Sheet>
  )
}
