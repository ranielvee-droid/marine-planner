import { forwardRef, type ButtonHTMLAttributes, type MouseEvent } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, LoaderCircle, type LucideIcon } from '../icons'
import { disabledLook, transition } from './styles'

export type ButtonVariant = 'primary' | 'secondary' | 'tonal' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = filled action, secondary = outlined, tonal, ghost = text, danger = destructive. */
  variant?: ButtonVariant
  /** md 48 dp; lg 56 dp (the screen's primary action at the bottom on phone). */
  size?: ButtonSize
  leadingIcon?: LucideIcon
  trailingIcon?: LucideIcon
  /** Busy: disables, sets aria-busy, swaps the leading icon for LoaderCircle; label and width stay. */
  loading?: boolean
  fullWidth?: boolean
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-action-bg text-action-fg border-action-border active:bg-action-pressed',
  secondary: 'bg-transparent text-text border-border-strong hover:bg-state-hover active:bg-state-pressed',
  tonal: 'bg-accent-muted text-accent-text border-transparent active:bg-accent-muted-pressed',
  ghost: 'bg-transparent text-accent-text border-transparent hover:bg-state-hover active:bg-state-pressed',
  danger:
    'bg-status-overdue-solid text-status-overdue-on-solid border-status-overdue-solid ring-1 ring-status-overdue-border active:ring-2',
}

const SIZES: Record<ButtonSize, string> = {
  md: 'h-12 min-h-12 px-5 text-body',
  lg: 'h-14 min-h-14 px-6 text-body-lg',
}

/** Filled and destructive buttons confirm with a light impact (state grammar). */
const HAPTIC_VARIANTS: ReadonlySet<ButtonVariant> = new Set(['primary', 'danger'])

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    leadingIcon: Leading,
    trailingIcon: Trailing,
    loading = false,
    fullWidth = false,
    disabled = false,
    type = 'button',
    className,
    children,
    onClick,
    ...rest
  },
  ref,
) {
  const inactive = disabled && !loading
  const iconSize = ICON_SIZES.md
  const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
    if (loading || disabled) return
    if (HAPTIC_VARIANTS.has(variant)) void haptics.tap()
    onClick?.(event)
  }
  const spinner = <LoaderCircle aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="spin-busy shrink-0" />
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-disabled={disabled || loading || undefined}
      data-variant={variant}
      onClick={handleClick}
      className={cn(
        'relative inline-flex min-w-22 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-button border-2 font-strong select-none',
        transition,
        SIZES[size],
        inactive ? cn(disabledLook, 'ring-0') : VARIANTS[variant],
        loading && 'cursor-progress',
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {Leading ? (
        loading ? (
          <span className="inline-flex size-6 items-center justify-center">{spinner}</span>
        ) : (
          <Leading aria-hidden size={iconSize} strokeWidth={ICON_STROKE} className="shrink-0" />
        )
      ) : null}
      {/* Without a leading icon the label keeps its box (and the button its width); the spinner sits on top. */}
      <span className={cn('truncate', loading && !Leading && 'text-transparent')}>{children}</span>
      {loading && !Leading ? <span className="absolute inset-0 flex items-center justify-center">{spinner}</span> : null}
      {Trailing ? <Trailing aria-hidden size={iconSize} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
    </button>
  )
})
