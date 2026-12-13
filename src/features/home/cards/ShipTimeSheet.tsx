import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { Button, InlineNotice, Numeral, Sheet, toast } from '@/design/components'
import { Minus, Plus } from '@/design/icons'
import type { Settings } from '@/domain/settings'
import { MAX_OFFSET_MINUTES, displayOffset, readClock, stepOffset } from '../dashboard'

export interface ShipTimeSheetProps {
  open: boolean
  onClose: () => void
  now: number
  time: Settings['time']
}

interface Step {
  minutes: number
  amountKey: 'today.step30' | 'today.step60'
}

const RETARD: Step[] = [
  { minutes: -60, amountKey: 'today.step60' },
  { minutes: -30, amountKey: 'today.step30' },
]
const ADVANCE: Step[] = [
  { minutes: 30, amountKey: 'today.step30' },
  { minutes: 60, amountKey: 'today.step60' },
]

/**
 * Quick ship-time change from Home: retard or advance by 30 min or 1 h when the ship crosses a
 * zone. Writes the same `time.zoneOffsetMinutes` setting as Settings > Time, saved on each tap.
 */
export function ShipTimeSheet({ open, onClose, now, time }: ShipTimeSheetProps) {
  const { t } = useTranslation('home')
  const { patchSetting } = useSettings()
  // Local value so quick repeated taps step from the last tap, not from the last completed save.
  const [offset, setOffset] = useState(time.zoneOffsetMinutes)
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  // Re-read the saved value each time the sheet opens.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setOffset(time.zoneOffsetMinutes)
  }

  const apply = (step: number): void => {
    const next = stepOffset(offset, step)
    if (next === null) return
    setOffset(next)
    void haptics.selection()
    queue.current = queue.current
      .then(() => patchSetting('time', { zoneOffsetMinutes: next }))
      .catch((err: unknown) => {
        reportError(err, { source: 'home.shipTime' })
        void haptics.error()
        toast({ message: t('today.saveFailed'), kind: 'error' })
      })
  }

  const ship = readClock(now, offset, time.use24h)
  const atLimit = Math.abs(offset) >= MAX_OFFSET_MINUTES

  const group = (heading: string, steps: Step[], verbKey: 'today.retardBy' | 'today.advanceBy', icon: typeof Minus) => (
    <div className="flex min-w-0 flex-col gap-2">
      <h3 className="text-label font-strong text-text-muted">{heading}</h3>
      {steps.map((step) => (
        <Button
          key={step.minutes}
          variant="tonal"
          leadingIcon={icon}
          aria-label={t(verbKey, { amount: t(step.amountKey) })}
          disabled={stepOffset(offset, step.minutes) === null}
          onClick={() => apply(step.minutes)}
          data-testid={`ship-time-step-${step.minutes}`}
          className="w-full"
        >
          {t(step.amountKey)}
        </Button>
      ))}
    </div>
  )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('today.sheetTitle')}
      description={t('today.sheetBody')}
      actions={
        <Button variant="primary" onClick={onClose} className="w-full medium:w-auto">
          {t('today.done')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4" data-testid="ship-time-sheet">
        <div>
          <p className="text-label font-strong text-text-muted">{t('today.offsetLabel')}</p>
          <Numeral data-testid="ship-time-offset" size="xl" value={displayOffset(offset)} maxChars={9} className="mt-1" />
          <p className="mt-2 flex items-baseline gap-2 border-t border-divider pt-2 text-label font-strong text-text-muted">
            <span>{t('today.shipTime')}</span>
            <Numeral data-testid="ship-time-preview" value={ship.time} qualifier={ship.period} />
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {group(t('today.retard'), RETARD, 'today.retardBy', Minus)}
          {group(t('today.advance'), ADVANCE, 'today.advanceBy', Plus)}
        </div>
        {atLimit ? <InlineNotice kind="info">{t('today.limit')}</InlineNotice> : null}
      </div>
    </Sheet>
  )
}
