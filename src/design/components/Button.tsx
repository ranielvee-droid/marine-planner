import { forwardRef, type ButtonHTMLAttributes, type MouseEvent } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, LoaderCircle, Trash2, type LucideIcon } from '../icons'
import { useRichMotion } from '../motionTier'
import { SuccessCheck } from './MotionGlyph'
import { disabledLook, transition } from './styles'
import { TextSwap } from './TextSwap'

export type ButtonVariant = 'primary' | 'secondary' | 'tonal' | 'ghost' | 'danger' | 'danger-ghost' | 'on-hero'
export type ButtonSize = 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * primary = the blue gradient pill (one per view), secondary = a white pill, tonal = a pale blue pill
   * ("Add …"), ghost = a flat text action, danger = the red pill of a delete confirm, danger-ghost = the flat
   * Delete entry point (red text + Trash2), on-hero = the white pill on a blue surface.
   */
  variant?: ButtonVariant
  /** md 48 dp; lg 56 dp (the screen's primary action at the bottom on phone). */
  size?: ButtonSize
  leadingIcon?: LucideIcon
  trailingIcon?: LucideIcon
  /** Busy: disables, sets aria-busy, swaps the leading icon for LoaderCircle; label and width stay. */
  loading?: boolean
  fullWidth?: boolean
  /** A ghost button that starts a line: pulled left by its padding, so its label lines up with the text around it. */
  flush?: boolean
  /**
   * Rich tier (tablets) only: the label while `loading` ("Backing up…"). Phones keep the label as is.
   * The swap rises in (text state swap) and the button reserves the width of every label it can show.
   */
  busyLabel?: string
  /**
   * Rich tier only: the success step of the swap ("Backed up", "Done"). Shown while `success` is true,
   * with the leading glyph replaced by a drawn SuccessCheck. Drive `success` with `useSuccessFlash()`.
   */
  successLabel?: string
  /** Rich tier only: show `successLabel` (ignored while `loading`). */
  success?: boolean
}

// Pills (48 dp high, radius 24). Primary is the only large blue fill among the buttons of a view; pressed
// darkens at once, plus scale 0.97 on tablets (motion.css, `data-variant`).
const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'border border-transparent bg-action-bg bg-(image:--gradient-accent) bg-origin-border text-action-fg shadow-(--shadow-accent) active:bg-(image:--gradient-accent-pressed) active:shadow-(--shadow-soft-pressed-solid)',
  secondary: 'border border-outline bg-surface-raised text-text hover:bg-state-hover active:bg-state-pressed',
  'on-hero': 'border border-transparent bg-surface text-accent-text hover:bg-state-hover active:bg-state-pressed',
  tonal: 'border border-transparent bg-accent-muted text-accent-text hover:bg-accent-muted-pressed active:bg-accent-muted-pressed',
  ghost: 'border border-transparent bg-transparent text-accent-text hover:bg-state-hover active:bg-state-pressed',
  // The confirm step of a delete (that dialog's one primary).
  danger: 'border border-transparent bg-status-overdue-solid bg-(image:--gradient-danger) bg-origin-border text-status-overdue-on-solid active:brightness-90',
  // The entry point to a delete (it opens the confirm): a flat text button told apart by Trash2 and its verb.
  'danger-ghost': 'border border-transparent bg-transparent text-status-overdue-fg hover:bg-state-hover active:bg-state-pressed',
}

/** Min height, not a fixed height: a long label (or 1.3x font scale) wraps instead of truncating (DESIGN.md §8). */
const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-12 py-2 text-body',
  lg: 'min-h-14 rounded-[28px] py-2 text-body-lg',
}

const PADDING: Record<ButtonSize, string> = { md: 'px-5', lg: 'px-6' }

/**
 * Loading without a leading icon: the spinner (20) + gap (8) = 28 px is taken out of the side padding,
 * so the label stays visible and the button keeps its exact width (md 20+20 -> 6+6+28, lg 24+24 -> 10+10+28).
 */
const LOADING_NO_ICON_PADDING: Record<ButtonSize, string> = { md: 'px-1.5', lg: 'px-2.5' }

/** Filled and destructive buttons confirm with a light impact (state grammar). */
const HAPTIC_VARIANTS: ReadonlySet<ButtonVariant> = new Set(['primary', 'danger', 'on-hero'])

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    leadingIcon,
    trailingIcon: Trailing,
    loading = false,
    fullWidth = false,
    flush = false,
    disabled = false,
    type = 'button',
    className,
    children,
    onClick,
    busyLabel,
    successLabel,
    success = false,
    ...rest
  },
  ref,
) {
  const rich = useRichMotion()
  // danger-ghost always reads as a delete: Trash2 unless the caller names another glyph.
  const Leading = leadingIcon ?? (variant === 'danger-ghost' ? Trash2 : undefined)
  const inactive = disabled && !loading
  const iconSize = ICON_SIZES.md
  const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
    if (loading || disabled) return
    if (HAPTIC_VARIANTS.has(variant)) void haptics.tap()
    onClick?.(event)
  }
  const spinner = <LoaderCircle aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="spin-busy shrink-0" />
  // Text state swap (rich tier): Create → Creating… → Done. Only for a plain string label.
  const swapping = rich && typeof children === 'string' && Boolean(busyLabel || successLabel)
  const succeeded = swapping && success && !loading && Boolean(successLabel)
  const label = swapping ? (
    <TextSwap
      align="center"
      text={loading && busyLabel ? busyLabel : succeeded && successLabel ? successLabel : (children as string)}
      reserve={[children as string, busyLabel, successLabel].filter((text): text is string => Boolean(text))}
    />
  ) : (
    children
  )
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
        'relative inline-flex max-w-full min-w-22 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-button font-strong select-none',
        flush ? 'text-left' : 'text-center',
        transition,
        SIZES[size],
        loading && !Leading ? LOADING_NO_ICON_PADDING[size] : PADDING[size],
        // Disabled is flat: a control that cannot be pressed is not raised.
        inactive ? cn(disabledLook, 'border') : VARIANTS[variant],
        loading && 'cursor-progress',
        fullWidth && 'w-full',
        flush && '-ml-5',
        className,
      )}
      {...rest}
    >
      {succeeded ? (
        // On a fill the glyph keeps the label colour; on an outlined or text button it takes status-ok.
        <SuccessCheck tone={variant === 'secondary' || variant === 'ghost' ? 'ok' : 'inherit'} size={iconSize} className="shrink-0" />
      ) : Leading ? (
        loading ? (
          <span className="inline-flex size-6 shrink-0 items-center justify-center">{spinner}</span>
        ) : (
          <Leading aria-hidden size={iconSize} strokeWidth={ICON_STROKE} className="shrink-0" />
        )
      ) : loading ? (
        spinner
      ) : null}
      {/* The label always stays visible (DESIGN.md §7 loading); long labels wrap, never truncate. */}
      <span className="min-w-0 break-words">{label}</span>
      {Trailing ? <Trailing aria-hidden size={iconSize} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
    </button>
  )
})
