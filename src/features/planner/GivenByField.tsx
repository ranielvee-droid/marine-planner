import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAutosave } from '@/data/autosave'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator, FilterPill, TextField } from '@/design/components'
import { tidyGivenBy } from '@/domain/jobOrders'

import { useGiverOptions } from './givers'

export function GiverPills({ options, value, onPick }: { options: readonly string[]; value: string; onPick: (name: string) => void }) {
  const { t } = useTranslation('planner')
  if (options.length === 0) return null
  return (
    <div role="group" aria-label={t('fields.givenBySuggestions')} className="flex flex-wrap gap-2" data-testid="planner-given-by-pills">
      {options.map((name) => {
        const chosen = value.trim().toLowerCase() === name.toLowerCase()
        return <FilterPill key={name} label={name} selected={chosen} aria-pressed={chosen} onClick={() => onPick(name)} />
      })}
    </div>
  )
}

/**
 * Who gave the job: free text, with the recent names (and the Chief Mate and the Master) offered as
 * pills under it, so the usual answer is one tap (recognition over recall). Saves as it settles and on
 * blur, like every detail field.
 */
export function GivenByField({ initial, suggestions, onSave, delay }: { initial: string; suggestions: readonly string[]; onSave: (value: string | null) => Promise<void>; delay?: number }) {
  const { t } = useTranslation('planner')
  const [draft, setDraft] = useState(initial)
  const options = useGiverOptions(suggestions)
  const value = draft.length > 100 ? undefined : tidyGivenBy(draft)
  const write = useCallback(
    async (next: string | null | undefined) => {
      if (next === undefined) return
      try {
        await onSave(next)
      } catch (err) {
        reportError(err, { source: 'planner.givenBy' })
        void haptics.error()
        throw err
      }
    },
    [onSave],
  )
  const { status, flush, retry } = useAutosave<string | null | undefined>({ value, save: write, delay })
  return (
    <div className="flex flex-col gap-2" data-testid="planner-field-given-by">
      <TextField
        label={t('fields.givenBy')}
        hint={t('fields.givenByHint')}
        value={draft}
        autoComplete="off"
        enterKeyHint="next"
        error={value === undefined ? t('fields.tooLong') : undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void flush()}
        autosave={<AutosaveIndicator status={status} onRetry={() => void retry()} />}
      />
      <GiverPills
        options={options}
        value={draft}
        onPick={(name) => {
          void haptics.selection()
          setDraft(name)
        }}
      />
    </div>
  )
}
