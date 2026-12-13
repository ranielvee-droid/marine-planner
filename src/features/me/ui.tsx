import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Card, CardDescription, CardHeader, CardTitle, Dialog, EmptyState } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronRight, ICON_SIZES, ICON_STROKE, Smartphone, Trash2, UserRound } from '@/design/icons'

import { telHref } from './fields'

export interface HubCardProps {
  id: string
  title: string
  description?: ReactNode
  trailing?: ReactNode
  children?: ReactNode
  /** The footer link ("Open sea service"). */
  openLabel?: string
  onOpen?: () => void
  className?: string
  'data-testid'?: string
}

/** A hub card: title, a short summary, and one "Open" text button at the bottom right. */
export function HubCard({ id, title, description, trailing, children, openLabel, onOpen, className, 'data-testid': testId }: HubCardProps) {
  return (
    <Card as="section" aria-labelledby={`${id}-title`} data-testid={testId} className={cn('flex flex-col gap-3', className)}>
      <CardHeader trailing={trailing}>
        <CardTitle id={`${id}-title`} as="h2">
          {title}
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      {children}
      {openLabel && onOpen ? (
        <div className="mt-auto -mr-2 flex justify-end">
          <Button variant="ghost" trailingIcon={ChevronRight} onClick={onOpen}>
            {openLabel}
          </Button>
        </div>
      ) : null}
    </Card>
  )
}

/** A `tel:` link styled as an outlined button (48 dp), with the number in the numeral face. */
export function CallLink({ phone, label, className, 'data-testid': testId }: { phone: string; label: string; className?: string; 'data-testid'?: string }) {
  return (
    <a
      href={telHref(phone)}
      aria-label={label}
      data-testid={testId}
      className={cn(
        'inline-flex min-h-12 max-w-full items-center gap-2 rounded-button border-2 border-border-strong px-4 py-2 font-strong text-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed night:border',
        className,
      )}
    >
      <Smartphone aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className="numerals min-w-0 break-all">{phone}</span>
    </a>
  )
}

/** Screen frame for a Me section: padding, gap, an optional heading row with an action. */
export function SectionPage({ children, testId, className }: { children: ReactNode; testId: string; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-4 p-4 medium:gap-5 medium:p-6', className)} data-testid={testId}>
      {children}
    </div>
  )
}

/** Shown on a section when no person exists yet (onboarding not finished). */
export function NoProfile({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation('me')
  return (
    <Card as="section">
      <EmptyState
        className="py-4"
        icon={UserRound}
        title={t('noProfile.title')}
        body={t('noProfile.body')}
        action={
          <Button variant="tonal" onClick={onStart}>
            {t('noProfile.action')}
          </Button>
        }
      />
    </Card>
  )
}

/** Delete confirmation (alertdialog): names what goes, primary destructive action last. */
export function ConfirmDelete({ open, title, body, busy, onCancel, onConfirm }: { open: boolean; title: string; body: string; busy?: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useTranslation('me')
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      role="alertdialog"
      title={title}
      description={body}
      actions={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('delete.cancel')}
          </Button>
          <Button variant="danger" leadingIcon={Trash2} loading={busy} onClick={onConfirm} data-testid="me-confirm-delete">
            {t('delete.confirm')}
          </Button>
        </>
      }
    />
  )
}

/**
 * The line under the app-bar title of a section: one sentence and the section's main action.
 * No second title: the app bar already names the screen (Phase 1 finding A-F19).
 */
export function SectionIntro({ description, action }: { description: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="max-w-[68ch] min-w-0 flex-1 basis-64 text-body text-text-muted">{description}</p>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
