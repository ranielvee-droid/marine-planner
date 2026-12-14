import { useState } from 'react'

import { AutosaveIndicator, DateField, type DateQuick } from '@/design/components'
import type { Ymd } from '@/domain/types'
import { useImmediateSave } from '@/features/certificates/fieldUtils'

export interface SavedDateProps {
  label: string
  hint?: string
  value: Ymd | null
  noExpiry?: boolean
  allowNoExpiry?: boolean
  required?: boolean
  clearable?: boolean
  min?: Ymd
  max?: Ymd
  quick?: readonly DateQuick[]
  today: Ymd
  source: string
  onSave: (value: Ymd | null, noExpiry: boolean) => Promise<void>
  testId: string
}

/** A DateField that saves on each committed pick, with the autosave status beside its label. */
export function SavedDate({ label, hint, value, noExpiry = false, allowNoExpiry, required, clearable, min, max, quick, today, source, onSave, testId }: SavedDateProps) {
  const { status, run, retry } = useImmediateSave(source)
  const [shown, setShown] = useState<{ value: Ymd | null; noExpiry: boolean }>({ value, noExpiry })
  return (
    <div data-testid={testId}>
      <DateField
        label={label}
        hint={hint}
        value={shown.value}
        noExpiry={shown.noExpiry}
        allowNoExpiry={allowNoExpiry}
        required={required}
        clearable={clearable}
        min={min}
        max={max}
        quick={quick}
        today={today}
        autosave={<AutosaveIndicator status={status} onRetry={retry} />}
        onChange={(next, change) => {
          const previous = shown
          setShown({ value: next, noExpiry: change.noExpiry })
          void run(() => onSave(next, change.noExpiry)).then((ok) => {
            if (!ok) setShown(previous)
          })
        }}
      />
    </div>
  )
}
