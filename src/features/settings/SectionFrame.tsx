import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, InlineNotice, type AutosaveStatus } from '@/design/components'
import { RotateCcw } from '@/design/icons'

export interface SectionFrameProps {
  id: string
  /**
   * The section's name. The app bar already shows it at every size (phone: the section is the
   * screen; tablet: the route title), so it is not drawn again: it labels the section for
   * assistive tech only (visually hidden heading + aria-labelledby).
   */
  title: ReactNode
  description?: ReactNode
  /**
   * Autosave status. In Settings the control is the state (a switch, a selected segment), so a
   * "Saved" chip would only repeat it: nothing is drawn while saving or saved. A failed save shows
   * an error notice with Retry above the first group, so it is never silent.
   */
  status?: AutosaveStatus
  onRetry?: () => void
  children: ReactNode
  testId?: string
}

/** One settings sub-screen: an optional description, then its groups 24 dp apart. */
export function SectionFrame({ id, title, description, status, onRetry, children, testId }: SectionFrameProps) {
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-6" data-testid={testId ?? `settings-${id}`}>
      <h2 id={`${id}-title`} className="sr-only">
        {title}
      </h2>
      {description ? <p className="max-w-[68ch] text-body text-text-muted">{description}</p> : null}
      {status === 'error' ? <SaveError onRetry={onRetry} /> : null}
      {children}
    </section>
  )
}

/** The one autosave state a settings screen shows: the change did not stick, with Retry. */
export function SaveError({ onRetry }: { onRetry?: () => void }) {
  const { t } = useTranslation('settings')
  return (
    <InlineNotice
      kind="error"
      data-testid="settings-save-error"
      action={
        onRetry ? (
          <Button variant="ghost" leadingIcon={RotateCcw} onClick={onRetry}>
            {t('common:autosave.retry')}
          </Button>
        ) : undefined
      }
    >
      {t('saveError')}
    </InlineNotice>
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

/**
 * Holds a full-width Segmented. While the choices fit one row the control draws its own frame; when
 * they do not (narrow phone, large font, a longer translation) the kit turns it into a radio list,
 * and the list then sits in a card like every other list instead of floating on the page.
 */
export function SegmentedFrame({ children }: { children: ReactNode }) {
  return (
    <div
      data-segmented-frame=""
      className="rounded-card has-[[data-layout=list]]:border has-[[data-layout=list]]:border-border has-[[data-layout=list]]:bg-surface has-[[data-layout=list]]:p-1 has-[[data-layout=list]]:shadow-(--shadow-1)"
    >
      {children}
    </div>
  )
}
