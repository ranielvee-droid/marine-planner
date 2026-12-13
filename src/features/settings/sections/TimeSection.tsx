import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Card, Segmented, SelectField, SettingRow } from '@/design/components'
import { Minus, Plus } from '@/design/icons'
import { nowIso } from '@/domain/ids'
import { formatIsoTime } from '@/lib/dates'

import { Field, SectionFrame, SegmentedFrame } from '../SectionFrame'
import { useSettingAutosave } from '../useSettingAutosave'
import { zoneName, zoneOptions } from '../zoneOffset'

/** The ±1 h buttons stay inside the real range. */
const MIN_OFFSET = -12 * 60
const MAX_OFFSET = 14 * 60

export interface TimeSectionProps {
  delay?: number
  /** Clock for the preview line (tests). */
  now?: () => string
}

/** UTC or ship time, the ship's offset (every offset −12:00…+14:00, or ±1 h), 24-hour clock, live preview. */
export function TimeSection({ delay = 0, now = nowIso }: TimeSectionProps) {
  const { t } = useTranslation('settings')
  const { value, setValue, autosave } = useSettingAutosave('time', delay)
  const [instant, setInstant] = useState(now)

  useEffect(() => {
    const id = window.setInterval(() => setInstant(now()), 30_000)
    return () => window.clearInterval(id)
  }, [now])

  const offset = value.zoneOffsetMinutes
  const options = zoneOptions(offset).map((minutes) => ({ value: String(minutes), label: zoneName(minutes) }))
  const step = (delta: number): void =>
    setValue((prev) => ({ ...prev, zoneOffsetMinutes: Math.min(MAX_OFFSET, Math.max(MIN_OFFSET, prev.zoneOffsetMinutes + delta)) }))

  const zoneTime = formatIsoTime(instant, { display: 'zone', zoneOffsetMinutes: value.zoneOffsetMinutes, use24h: value.use24h })
  const utcTime = formatIsoTime(instant, { display: 'utc', use24h: value.use24h })

  return (
    <SectionFrame id="time" title={t('sections.time.title')} status={autosave.status} onRetry={() => void autosave.retry()}>
      <Field label={t('time.display')}>
        <SegmentedFrame>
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
        </SegmentedFrame>
      </Field>
      <div className="@container flex flex-col gap-2" data-testid="zone-offset">
        <SelectField
          label={t('time.offset')}
          hint={t('time.offsetHint')}
          options={options}
          value={String(offset)}
          onChange={(minutes) => setValue((prev) => ({ ...prev, zoneOffsetMinutes: Number(minutes) }))}
        />
        {/* Side by side once both labels fit on one line each; stacked on the narrowest phones. */}
        <div className="grid grid-cols-1 gap-2 @[22rem]:grid-cols-2">
          <Button variant="secondary" leadingIcon={Minus} onClick={() => step(-60)} disabled={offset - 60 < MIN_OFFSET} data-testid="zone-retard">
            {t('time.retard')}
          </Button>
          <Button variant="secondary" leadingIcon={Plus} onClick={() => step(60)} disabled={offset + 60 > MAX_OFFSET} data-testid="zone-advance">
            {t('time.advance')}
          </Button>
        </div>
      </div>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-body text-text-muted" data-testid="time-preview">
        <span>{t('time.previewLabel')}</span>
        <span>
          {t('time.zone')} <span className="numerals text-numeral-fg">{zoneTime}</span>
        </span>
        <span aria-hidden>·</span>
        <span className="numerals text-text">{utcTime}</span>
      </p>
      <Card padding="none">
        <SettingRow
          title={t('time.use24h')}
          description={t('time.use24hDescription')}
          toggle={{ checked: value.use24h, onChange: (use24h) => setValue((prev) => ({ ...prev, use24h })) }}
          data-testid="time-24h"
        />
      </Card>
    </SectionFrame>
  )
}
