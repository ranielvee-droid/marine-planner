import type { ReactNode } from 'react'

import { cn } from '@/design/cn'
import { AutosaveIndicator, type AutosaveStatus } from '@/design/components'

export interface SectionFrameProps {
  id: string
  /**
   * The section's name. The app bar already shows it at every size (phone: the section is the
   * screen; tablet: the route title), so it is not drawn again: it labels the section for
   * assistive tech only (visually hidden heading + aria-labelledby).
   */
  title: ReactNode
  description?: ReactNode
  /** Autosave status ("Saved", "Saving…", "Not saved – retry"), at the top end of the section. */
  status?: AutosaveStatus
  onRetry?: () => void
  children: ReactNode
  testId?: string
}

/** One settings sub-screen: description + saved indicator, then its groups 24 dp apart. */
export function SectionFrame({ id, title, description, status, onRetry, children, testId }: SectionFrameProps) {
  const hasHeader = Boolean(description) || status !== undefined
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-6" data-testid={testId ?? `settings-${id}`}>
      <h2 id={`${id}-title`} className="sr-only">
        {title}
      </h2>
      {hasHeader ? (
        // Without a description the row only reserves the indicator's spot (top end), kept tight to the first group.
        <div className={cn('flex flex-wrap items-start justify-between gap-x-3 gap-y-1', !description && '-mb-4 justify-end')}>
          {description ? <p className="min-w-0 flex-1 basis-60 text-body text-text-muted">{description}</p> : null}
          {status !== undefined ? <AutosaveIndicator status={status} onRetry={onRetry} /> : null}
        </div>
      ) : null}
      {children}
    </section>
  )
}

/** A labelled control block inside a section (label above, hint below). */
export function Field({ label, hint, children, labelId }: { label: ReactNode; hint?: ReactNode; children: ReactNode; labelId?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className="text-label font-strong text-text-muted">
        {label}
      </p>
      {children}
      {hint ? <p className="text-label font-body text-text-muted">{hint}</p> : null}
    </div>
  )
}
