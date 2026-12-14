import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { CircleCheck, ICON_SIZES, ICON_STROKE, Info, TriangleAlert, X, type LucideIcon } from '../icons'
import { SuccessCheck } from './MotionGlyph'
import type { ToastAction, ToastKind } from './toastStore'

const ICONS: Record<ToastKind, LucideIcon> = { info: Info, success: CircleCheck, error: TriangleAlert }

export interface SnackbarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  kind?: ToastKind
  message: string
  action?: ToastAction
  onDismiss?: () => void
  /** Accessible name of the X button (common actions.close). */
  dismissLabel?: string
}

/**
 * The snackbar surface used by ToastViewport (and shown statically in the gallery):
 * surface-inverse + text-inverse, action in inverse-action; Night adds a border-strong edge and
 * underlines the action because colour cannot separate it from the message.
 */
export function Snackbar({ kind = 'info', message, action, onDismiss, dismissLabel, className, ...rest }: SnackbarProps) {
  const Icon = ICONS[kind]
  return (
    <div
      role={kind === 'error' ? 'alert' : undefined}
      className={cn(
        'flex min-h-12 w-full items-center gap-3 rounded-snackbar bg-surface-inverse py-1 pr-1 pl-4 text-body text-text-inverse shadow-(--shadow-soft-overlay) night:border night:border-border-strong',
        className,
      )}
      {...rest}
    >
      {kind === 'success' ? (
        // Rich tier: the success glyph draws itself as the toast arrives (in the snackbar's own colour).
        <SuccessCheck tone="inherit" size={ICON_SIZES.sm} className="shrink-0" />
      ) : (
        <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
      )}
      <p className="m-0 line-clamp-2 min-w-0 flex-1 py-2">{message}</p>
      {action ? (
        <button
          type="button"
          onClick={action.onAction}
          className="min-h-12 shrink-0 cursor-pointer rounded-button px-3 text-body font-strong text-inverse-action night:underline night:underline-offset-4"
        >
          {action.label}
        </button>
      ) : null}
      {onDismiss && dismissLabel ? (
        <button
          type="button"
          aria-label={dismissLabel}
          onClick={onDismiss}
          className="inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-button text-text-inverse"
        >
          <X aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
        </button>
      ) : null}
    </div>
  )
}
