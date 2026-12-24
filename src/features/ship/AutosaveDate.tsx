import { useState } from 'react'

import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator, DateField, type AutosaveStatus, type DateFieldProps } from '@/design/components'
import type { Ymd } from '@/domain/types'

export interface AutosaveDateProps extends Omit<DateFieldProps, 'value' | 'onChange' | 'autosave'> {
  /** The stored date. The field follows it when another field re-derives it. */
  stored: Ymd | null
  /** Writes the date. Throwing shows "Not saved" with Retry and keeps the choice on screen. */
  save: (value: Ymd | null) => Promise<void>
  /** Where errors are reported from (error log `source`). */
  source: string
  'data-testid'?: string
}

/** A date field that saves itself: one write per date set in the sheet, with the autosave status beside the label. */
export function AutosaveDate({ stored, save, source, 'data-testid': testId, ...rest }: AutosaveDateProps) {
  const [seen, setSeen] = useState(stored)
  const [draft, setDraft] = useState(stored)
  const [status, setStatus] = useState<AutosaveStatus>('idle')
  if (seen !== stored) {
    setSeen(stored)
    setDraft(stored)
  }
  const write = async (next: Ymd | null): Promise<void> => {
    setDraft(next)
    setStatus('saving')
    try {
      await save(next)
      setStatus('saved')
    } catch (err) {
      reportError(err, { source })
      setStatus('error')
      void haptics.error()
    }
  }
  return (
    <div data-testid={testId} className="min-w-0">
      <DateField {...rest} value={draft} onChange={(next) => void write(next)} autosave={<AutosaveIndicator status={status} onRetry={() => void write(draft)} />} />
    </div>
  )
}
