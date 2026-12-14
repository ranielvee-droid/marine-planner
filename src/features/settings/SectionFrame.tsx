import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { Button, Card, InlineNotice, type AutosaveStatus } from '@/design/components'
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

/**
 * One settings sub-screen: an optional description flat on the background, then its groups 32 dp
 * apart (more space above a group's name than below it, craft rules C15).
 */
export function SectionFrame({ id, title, description, status, onRetry, children, testId }: SectionFrameProps) {
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-8" data-testid={testId ?? `settings-${id}`}>
      <h2 id={`${id}-title`} className="sr-only">
        {title}
      </h2>
      {description ? <p className="max-w-[68ch] text-left text-body text-text-muted">{description}</p> : null}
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

export interface SettingsGroupProps {
  /** Group name, flat above the raised block (a label that names a group of rows, craft rules D3). */
  title?: ReactNode
  /** Accessible name when there is no visible title. */
  label?: string
  /** Guidance about the whole group: flat on the background under the block, never inside it. */
  footnote?: ReactNode
  children: ReactNode
  testId?: string
}

/**
 * One settings block (soft-surface §5a, craft rules E9): the group's rows in one raised container,
 * divided by hairlines. The group name sits flat above it and any guidance flat below it.
 */
export function SettingsGroup({ title, label, footnote, children, testId }: SettingsGroupProps) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} aria-label={title ? undefined : label} className="flex flex-col gap-2" data-testid={testId}>
      {title ? (
        <h3 id={id} className="px-1 text-label font-strong text-text-muted">
          {title}
        </h3>
      ) : null}
      <Card padding="none">{children}</Card>
      {footnote ? <div className="px-1 text-label font-body text-text-muted">{footnote}</div> : null}
    </section>
  )
}

export interface ControlRowProps {
  /** Omit when the control carries its own visible label (a SelectField). */
  title?: ReactNode
  description?: ReactNode
  /** Id for the title, so the control inside can be labelled by it. */
  titleId?: string
  /** The control: a full-width Segmented, chips or a field (with its own buttons). */
  children: ReactNode
  'data-testid'?: string
}

/**
 * A row of a settings block whose control does not fit trailing (a Segmented, a select with its
 * steppers): title and supporting line, then the control under them. Pads and divides like SettingRow,
 * so the two mix in one block. A Segmented that turns into a radio list draws no frame of its own here.
 */
export function ControlRow({ title, description, titleId, children, 'data-testid': testId }: ControlRowProps) {
  return (
    <div data-setting-row="" data-testid={testId} className="@container border-divider not-first:border-t">
      {/* Wide rows (a tablet detail panel): title left, the control right at a readable width, so a
          two-choice control never stretches across the screen. Narrow rows: the control under the title. */}
      <div className={cn('flex flex-col gap-3 px-4 py-4 medium:px-5', title != null && '@2xl:flex-row @2xl:items-center @2xl:gap-6')}>
        {title ? (
          <div className="min-w-0 @2xl:flex-1">
            <p id={titleId} className="text-body-lg break-words text-text">
              {title}
            </p>
            {description ? <p className="mt-0.5 text-label font-body text-text-muted">{description}</p> : null}
          </div>
        ) : null}
        <div className={cn('min-w-0', title != null && '@2xl:w-[26rem] @2xl:shrink-0')}>{children}</div>
      </div>
    </div>
  )
}
