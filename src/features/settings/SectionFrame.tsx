import type { ReactNode } from 'react'

import { AutosaveIndicator, type AutosaveStatus } from '@/design/components'

export interface SectionFrameProps {
  id: string
  title: ReactNode
  description?: ReactNode
  /** Autosave status shown beside the title ("Saved", "Saving…", "Not saved – retry"). */
  status?: AutosaveStatus
  onRetry?: () => void
  /** Hide the heading (when the app bar already shows it, compact). */
  children: ReactNode
  testId?: string
}

/** One settings sub-screen: heading + saved indicator, then its groups 24 dp apart. */
export function SectionFrame({ id, title, description, status, onRetry, children, testId }: SectionFrameProps) {
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-6" data-testid={testId ?? `settings-${id}`}>
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 id={`${id}-title`} className="min-w-0 text-headline font-strong text-balance text-text">
            {title}
          </h2>
          {status !== undefined ? <AutosaveIndicator status={status} onRetry={onRetry} /> : null}
        </div>
        {description ? <p className="text-body text-text-muted">{description}</p> : null}
      </header>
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
