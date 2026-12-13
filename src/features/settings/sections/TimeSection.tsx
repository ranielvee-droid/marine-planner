import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Segmented, TextField, Toggle } from '@/design/components'
import { nowIso } from '@/domain/ids'
import { formatIsoTime, formatZoneOffset } from '@/lib/dates'

import { ChoiceChips } from '../ChoiceChips'
import { Field, SectionFrame } from '../SectionFrame'
import { useSettingAutosave } from '../useSettingAutosave'
import { CUSTOM_ZONE, parseCustomZone, ZONE_PRESETS, zoneChoice, zoneLabel } from '../zoneOffset'

export interface TimeSectionProps {
  delay?: number
  /** Clock for the preview line (tests). */
  now?: () => string
}

/** UTC or ship time, the ship's offset (common offsets + typed), 24-hour clock, with a live preview. */
export function TimeSection({ delay = 0, now = nowIso }: TimeSectionProps) {
  const { t } = useTranslation('settings')
  const { value, setValue, autosave } = useSettingAutosave('time', delay)
  const [customOpen, setCustomOpen] = useState(() => zoneChoice(value.zoneOffsetMinutes) === CUSTOM_ZONE)
  const [customText, setCustomText] = useState(() => (zoneChoice(value.zoneOffsetMinutes) === CUSTOM_ZONE ? formatZoneOffset(value.zoneOffsetMinutes).replace('UTC', '') : ''))
  const [customError, setCustomError] = useState(false)
  const customRef = useRef<HTMLInputElement>(null)
  const [instant, setInstant] = useState(now)

  useEffect(() => {
    const id = window.setInterval(() => setInstant(now()), 30_000)
    return () => window.clearInterval(id)
  }, [now])

  const chips = [
    ...ZONE_PRESETS.map((minutes) => ({ value: String(minutes), label: zoneLabel(minutes), numeric: true })),
    { value: CUSTOM_ZONE, label: t('time.custom') },
  ]
  const chipValue = customOpen ? CUSTOM_ZONE : zoneChoice(value.zoneOffsetMinutes)

  const applyCustom = (text: string): void => {
    setCustomText(text)
    const minutes = parseCustomZone(text)
    setCustomError(minutes === null && text.trim() !== '')
    if (minutes !== null) setValue((prev) => ({ ...prev, zoneOffsetMinutes: minutes }))
  }

  const zoneTime = formatIsoTime(instant, { display: 'zone', zoneOffsetMinutes: value.zoneOffsetMinutes, use24h: value.use24h })
  const utcTime = formatIsoTime(instant, { display: 'utc', use24h: value.use24h })

  return (
    <SectionFrame id="time" title={t('sections.time.title')} status={autosave.status} onRetry={() => void autosave.retry()}>
      <Field label={t('time.display')}>
        <Segmented
          label={t('time.display')}
          options={[
            { value: 'utc', label: t('time.utc') },
            { value: 'zone', label: t('time.zone') },
          ]}
          value={value.display}
          onChange={(display) => setValue((prev) => ({ ...prev, display }))}
          fullWidth
        />
      </Field>
      <Field label={<span id="time-offset-label">{t('time.offset')}</span>} hint={t('time.offsetHint')}>
        <ChoiceChips
          label={t('time.offset')}
          labelledBy="time-offset-label"
          options={chips}
          value={chipValue}
          testId="zone-chips"
          onChange={(choice) => {
            if (choice === CUSTOM_ZONE) {
              // "Other" is chosen to type something new: start empty (the current offset stays
              // until a valid one is typed) and put the cursor in the field.
              if (!customOpen) {
                setCustomText('')
                setCustomError(false)
              }
              setCustomOpen(true)
              requestAnimationFrame(() => customRef.current?.focus())
              return
            }
            setCustomOpen(false)
            setCustomError(false)
            setValue((prev) => ({ ...prev, zoneOffsetMinutes: Number(choice) }))
          }}
        />
        {customOpen ? (
          <TextField
            label={t('time.customLabel')}
            hint={t('time.customHint')}
            value={customText}
            numeric
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => applyCustom(e.target.value)}
            onBlur={() => void autosave.flush()}
            error={customError ? t('time.customError') : undefined}
            data-testid="zone-custom"
            placeholder={t('time.customPlaceholder')}
            ref={customRef}
          />
        ) : null}
      </Field>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-body text-text-muted" data-testid="time-preview">
        <span>{t('time.previewLabel')}</span>
        <span>
          {t('time.zone')} <span className="numerals text-numeral-fg">{zoneTime}</span>
        </span>
        <span aria-hidden>·</span>
        <span className="numerals text-text">{utcTime}</span>
      </p>
      <Toggle
        checked={value.use24h}
        onChange={(use24h) => setValue((prev) => ({ ...prev, use24h }))}
        label={t('time.use24h')}
        description={t('time.use24hDescription')}
      />
    </SectionFrame>
  )
}
