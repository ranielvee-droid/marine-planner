import { useCallback, useState } from 'react'

import { useAutosave } from '@/data/autosave'
import { reportError } from '@/data/platform/errorReporting'
import { haptics } from '@/data/platform/haptics'
import { AutosaveIndicator } from '@/design/components'
import { NotesField } from '@/features/ship/checks/NotesField'

const MAX = 4000

/**
 * The certificate's notes, saved as they are typed (debounced, flushed on blur and when the screen
 * closes). The ship's own field rather than the documents' one: its resize grip is hidden in Night,
 * where the browser draws it in grey light.
 */
export function CertNotes({ label, initial, save, delay, tooLongText }: { label: string; initial: string; save: (value: string | null) => Promise<void>; delay?: number; tooLongText: string }) {
  const [draft, setDraft] = useState(initial)
  const trimmed = draft.trim()
  const tooLong = trimmed.length > MAX
  const write = useCallback(
    async (next: string | null | undefined) => {
      if (next === undefined) return
      try {
        await save(next)
      } catch (err) {
        reportError(err, { source: 'shipCertificates.notes' })
        void haptics.error()
        throw err
      }
    },
    [save],
  )
  const { status, retry } = useAutosave<string | null | undefined>({ value: tooLong ? undefined : trimmed || null, save: write, delay })
  return (
    <NotesField
      label={label}
      value={draft}
      rows={4}
      maxLength={MAX + 1}
      error={tooLong ? tooLongText : undefined}
      onChange={setDraft}
      aside={<AutosaveIndicator status={status} onRetry={() => void retry()} />}
      data-testid="ship-cert-field-notes"
    />
  )
}
