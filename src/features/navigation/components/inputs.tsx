import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, DateField, Segmented } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronDown, ChevronUp, Clock } from '@/design/icons'
import { todayYmd } from '@/domain/ymd'

import type { Astro } from '../astro'
import { nowIn, type ObservationState, type PositionState, type TimeMode, type TimeState } from '../inputs'
import { formatClock, parseChronometerError, parseClock, parseIndexError, parseNumber, parseZoneDescription, formatZoneDescription } from '../parse'
import { AngleField, ParsedField } from './fields'

/** A titled group of fields on its own white card; `plain` when the group already holds a list surface. */
export function FormGroup({ title, description, plain = false, children, className, testId }: { title: ReactNode; description?: ReactNode; plain?: boolean; children: ReactNode; className?: string; testId?: string }) {
  return (
    <section className={cn('flex flex-col gap-4', !plain && 'rounded-card bg-surface p-4.5 shadow-(--shadow-soft-raised-1) medium:p-6', className)} data-testid={testId}>
      <div>
        <h3 className="text-title font-strong text-balance text-text">{title}</h3>
        {description ? <p className="mt-1 text-body text-text-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

/** Fields side by side from medium up (two equal columns), stacked on phones. */
export function FieldRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-1 items-start gap-4 medium:grid-cols-2', className)}>{children}</div>
}

export interface TimeFieldsProps {
  state: TimeState
  onChange: (patch: Partial<TimeState>) => void
  /** Longitude (east +) for LMT and for "the time now" in LMT; null until entered. */
  lon: number | null
  /** The UTC the tool will use, already formatted by the core ("21 Jun 2026 08:30:00 UTC"). */
  utcText: string | null
  /** The mode was changed by the officer (remember it). */
  onModeChange?: (mode: TimeMode) => void
  title?: ReactNode
  testId?: string
}

/** Time in UTC, zone time with its ZD, or LMT; the optional chronometer error; and the UTC that is used. */
export function TimeFields({ state, onChange, lon, utcText, onModeChange, title, testId = 'nav-time' }: TimeFieldsProps) {
  const { t } = useTranslation('navigation')
  const clockLabel = state.mode === 'utc' ? t('time.clockUtc') : state.mode === 'zone' ? t('time.clockZone') : t('time.clockLmt')
  const useNow = (): void => {
    const now = nowIn(state, lon)
    onChange({ date: now.date, clock: formatClock(now.seconds) })
  }
  return (
    <FormGroup title={title ?? t('time.title')} testId={testId}>
      <Segmented
        label={t('time.modeLabel')}
        fullWidth
        options={[
          { value: 'utc', label: t('time.modes.utc') },
          { value: 'zone', label: t('time.modes.zone') },
          { value: 'lmt', label: t('time.modes.lmt') },
        ]}
        value={state.mode}
        onChange={(mode) => {
          onChange({ mode })
          onModeChange?.(mode)
        }}
      />
      {/* Side by side only where the date fits in full: a tablet's form column can be narrower than a phone. */}
      <div className="@container">
        <div className="grid grid-cols-1 items-start gap-4 @min-[26rem]:grid-cols-2">
          <DateField label={t('time.date')} value={state.date} onChange={(date) => onChange({ date })} quick={['today', 'yesterday']} today={todayYmd(new Date(), 'utc')} />
          <div className="flex min-w-0 flex-col gap-1">
            <ParsedField
              label={clockLabel}
              value={state.clock}
              onChange={(clock) => onChange({ clock })}
              parse={parseClock}
              field="clock"
              format={formatClock}
              placeholder={t('time.clockPlaceholder')}
              testId="nav-clock"
            />
            <Button variant="ghost" leadingIcon={Clock} onClick={useNow} flush className="self-start" data-testid="nav-time-now">
              {t('time.useNow')}
            </Button>
          </div>
        </div>
      </div>
      {state.mode === 'zone' ? (
        <ParsedField
          label={t('time.zd')}
          value={state.zd}
          onChange={(zd) => onChange({ zd })}
          parse={parseZoneDescription}
          field="zd"
          format={formatZoneDescription}
          hint={t('time.zdHint')}
          inputMode="text"
          testId="nav-zd"
        />
      ) : null}
      {state.mode === 'lmt' ? <p className="text-label text-text-muted">{t('time.lmtHint')}</p> : null}
      {state.mode === 'utc' ? (
        <ParsedField
          label={t('time.chrono')}
          value={state.chrono}
          onChange={(chrono) => onChange({ chrono })}
          parse={parseChronometerError}
          field="chrono"
          unit="s"
          hint={t('time.chronoHint')}
          inputMode="text"
          testId="nav-chrono"
        />
      ) : null}
      <p className="text-body text-text" data-testid="nav-utc-used" aria-live="polite">
        {utcText ? (
          <>
            {t('time.utcUsed')} <span className="numerals text-numeral-fg">{utcText}</span>
          </>
        ) : (
          <span className="text-text-muted">{t('time.utcPending')}</span>
        )}
      </p>
    </FormGroup>
  )
}

export interface PositionFieldsProps {
  astro: Astro
  state: PositionState
  onChange: (patch: Partial<PositionState>) => void
  title?: ReactNode
  description?: ReactNode
  /** A readable latitude and longitude were entered (remember them as the last DR). */
  onCommit?: () => void
  testId?: string
}

export function PositionFields({ astro, state, onChange, title, description, onCommit, testId = 'nav-position' }: PositionFieldsProps) {
  const { t } = useTranslation('navigation')
  return (
    <FormGroup title={title ?? t('position.title')} description={description} testId={testId}>
      <AngleField
        label={t('position.lat')}
        kind="lat"
        value={state.lat}
        onChange={(lat) => onChange({ lat })}
        hemisphere={state.latHem}
        onHemisphere={(h) => onChange({ latHem: h as 'N' | 'S' })}
        formatDM={(d) => astro.formatDM(d)}
        placeholder={t('position.latPlaceholder')}
        onCommit={onCommit}
        testId="nav-lat"
      />
      <AngleField
        label={t('position.lon')}
        kind="lon"
        value={state.lon}
        onChange={(lon) => onChange({ lon })}
        hemisphere={state.lonHem}
        onHemisphere={(h) => onChange({ lonHem: h as 'E' | 'W' })}
        formatDM={(d) => astro.formatDM(d)}
        placeholder={t('position.lonPlaceholder')}
        onCommit={onCommit}
        testId="nav-lon"
      />
    </FormGroup>
  )
}

export interface ObservationFieldsProps {
  state: ObservationState
  onChange: (patch: Partial<ObservationState>) => void
  /** Remember a value as the new default (navigation settings). */
  onRemember: (patch: { heightOfEyeM?: number; indexErrorMin?: number; temperatureC?: number; pressureHPa?: number }) => void
  /** Index error applies to sextant altitudes only (not to amplitudes). */
  showIndexError?: boolean
  title?: ReactNode
  children?: ReactNode
}

/** Height of eye and index error (defaults from navigation settings); temperature and pressure behind "More details". */
export function ObservationFields({ state, onChange, onRemember, showIndexError = true, title, children }: ObservationFieldsProps) {
  const { t } = useTranslation('navigation')
  const [more, setMore] = useState(false)
  return (
    <FormGroup title={title ?? t('observation.title')} testId="nav-observation">
      {children}
      <FieldRow>
        <ParsedField
          label={t('observation.hoe')}
          value={state.hoe}
          onChange={(hoe) => onChange({ hoe })}
          parse={(text) => parseNumber(text, { min: 0, max: 100, unit: /\s*m$/i })}
          field="hoe"
          unit="m"
          onCommit={(heightOfEyeM) => onRemember({ heightOfEyeM })}
          testId="nav-hoe"
        />
        {showIndexError ? (
          <ParsedField
            label={t('observation.ie')}
            value={state.ie}
            onChange={(ie) => onChange({ ie })}
            parse={parseIndexError}
            field="ie"
            unit="′"
            hint={t('observation.ieHint')}
            format={(v) => v.toFixed(1)}
            onCommit={(indexErrorMin) => onRemember({ indexErrorMin })}
            inputMode="text"
            testId="nav-ie"
          />
        ) : null}
      </FieldRow>
      <Button
        variant="ghost"
        trailingIcon={more ? ChevronUp : ChevronDown}
        aria-expanded={more}
        onClick={() => setMore((v) => !v)}
        flush
        className="self-start"
        data-testid="nav-more-details"
      >
        {more ? t('observation.fewerDetails') : t('observation.moreDetails')}
      </Button>
      {more ? (
        <FieldRow>
          <ParsedField
            label={t('observation.temp')}
            value={state.temp}
            onChange={(temp) => onChange({ temp })}
            parse={(text) => parseNumber(text, { min: -60, max: 60, unit: /\s*°?\s*c$/i })}
            field="temp"
            unit="°C"
            onCommit={(temperatureC) => onRemember({ temperatureC })}
            testId="nav-temp"
          />
          <ParsedField
            label={t('observation.pressure')}
            value={state.pressure}
            onChange={(pressure) => onChange({ pressure })}
            parse={(text) => parseNumber(text, { min: 800, max: 1100, unit: /\s*(hpa|mb|mbar)$/i })}
            field="pressure"
            unit="hPa"
            onCommit={(pressureHPa) => onRemember({ pressureHPa })}
            testId="nav-pressure"
          />
        </FieldRow>
      ) : null}
    </FormGroup>
  )
}
