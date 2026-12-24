import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Card, CardHeader, CardTitle, Dialog, EmptyState, PageContainer, type TileTone } from '@/design/components'
import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, Smartphone, Trash2, UserRound, type LucideIcon } from '@/design/icons'

import { telHref } from './fields'

export interface HubCardProps {
  id: string
  title: string
  icon?: LucideIcon
  iconTone?: TileTone
  trailing?: ReactNode
  children?: ReactNode
  /** The whole card opens the section (the open grammar: one target, chevron in the header). */
  onOpen: () => void
  className?: string
  'data-testid'?: string
}

/**
 * A hub card: the whole card is one target (`Card interactive`), named by its title, with the
 * summary as its description. No footer link and no other controls inside (no call link, no eye).
 */
export function HubCard({ id, title, icon, iconTone, trailing, children, onOpen, className, 'data-testid': testId }: HubCardProps) {
  return (
    <Card interactive onClick={onOpen} aria-labelledby={`${id}-title`} aria-describedby={children ? `${id}-body` : undefined} data-testid={testId} className={className}>
      <CardHeader trailing={trailing} icon={icon} iconTone={iconTone}>
        <CardTitle id={`${id}-title`} as="h2">
          {title}
        </CardTitle>
      </CardHeader>
      {children ? (
        <div id={`${id}-body`} className="mt-3 flex flex-col gap-3">
          {children}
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
        'inline-flex min-h-12 max-w-full items-center gap-2 rounded-button border border-outline bg-surface-raised px-4 py-2 font-strong text-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed',
        className,
      )}
    >
      <Smartphone aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0" />
      <span className="numerals min-w-0 break-all">{phone}</span>
    </a>
  )
}

/**
 * Screen frame for a Me section: the PageContainer width rule (`form` for every sub-screen, left on
 * the title gutter, never centred; `dashboard` for the hub's card grid) and the section rhythm.
 */
export function SectionPage({ children, testId, className, variant = 'form' }: { children: ReactNode; testId: string; className?: string; variant?: 'form' | 'dashboard' }) {
  return (
    <PageContainer variant={variant} className={cn('flex flex-col gap-4 medium:gap-5', className)} data-testid={testId}>
      {children}
    </PageContainer>
  )
}

/** Shown on a section when no person exists yet (onboarding not finished). */
export function NoProfile({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation('me')
  return (
    <Card as="section" variant="flat">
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

/**
 * Delete confirmation (alertdialog): names what goes, "Cancel" on the left and the destructive verb on the
 * right. The verb repeats the button that opened it ("Delete account" confirms Delete account, "Remove
 * photo" confirms Remove photo).
 */
export function ConfirmDelete({
  open,
  title,
  body,
  busy,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  open: boolean
  title: string
  body: string
  busy?: boolean
  /** The verb on the destructive button (default "Delete"). */
  confirmLabel?: string
  onCancel: () => void
  onConfirm: () => void
}) {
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
          {/* Cancel and the destructive verb on opposite sides of the row (craft rule C5). */}
          <Button variant="secondary" disabled={busy} onClick={onCancel} className="mr-auto">
            {t('delete.cancel')}
          </Button>
          <Button variant="danger" leadingIcon={Trash2} loading={busy} busyLabel={t('delete.busy')} onClick={onConfirm} data-testid="me-confirm-delete">
            {confirmLabel ?? t('delete.confirm')}
          </Button>
        </>
      }
    />
  )
}

/**
 * The line under the app-bar title of a section: one sentence. No second title (the app bar already
 * names the screen) and no action here: "Add …" sits in the SectionHeader `action` slot of the list.
 */
export function SectionIntro({ description }: { description: ReactNode }) {
  return <p className="max-w-[68ch] text-body text-text-muted">{description}</p>
}
