import { forwardRef, type ButtonHTMLAttributes, type MouseEvent } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, LoaderCircle, Trash2, type LucideIcon } from '../icons'
import { useRichMotion } from '../motionTier'
import { SuccessCheck } from './MotionGlyph'
import { disabledLook, transition } from './styles'
import { TextSwap } from './TextSwap'

export type ButtonVariant = 'primary' | 'secondary' | 'tonal' | 'ghost' | 'danger' | 'danger-ghost'
export type ButtonSize = 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * primary = the solid teal key (one per view), secondary = a raised neutral key, tonal = a raised teal-tint
   * key ("Add …"), ghost = a flat text action, danger = the solid red key of a delete confirm, danger-ghost =
   * the flat Delete entry point (red text + Trash2; Night action-fg).
   */
  variant?: ButtonVariant
  /** md 48 dp; lg 56 dp (the screen's primary action at the bottom on phone). */
  size?: ButtonSize
  leadingIcon?: LucideIcon
  trailingIcon?: LucideIcon
  /** Busy: disables, sets aria-busy, swaps the leading icon for LoaderCircle; label and width stay. */
  loading?: boolean
  fullWidth?: boolean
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

// Soft surface (DESIGN.md Elevation; docs/design/soft-surface.md §6): a raised key is pressable, so
// primary, secondary, tonal and danger are raised keys with a 1 dp edge or a solid fill (the boundary holds
// when glare removes the shadow); ghost and danger-ghost are flat text actions. Pressed is raised -> inset,
// an instant cut, plus scale 0.97 on tablets (motion.css, `data-variant`). Primary is the only large solid
// teal fill on a view (one per view).
// Night rule 7: the accent survives as shape. Primary = 2 dp action-border (#FF0000) frame on the
// action-bg (#1A0000) fill (the tokens already resolve to that in Night); secondary steps down to a
// 1 dp border-strong hairline with no fill, so the two never read as the same object in the dark.
// Every soft shadow is transparent in Night. Heights are min-heights on the border box, so the frame
// keeps the 48 / 56 dp target.
const RAISED = 'shadow-(--shadow-soft-raised-1) hover:shadow-(--shadow-soft-raised-2)'
const VARIANTS: Record<ButtonVariant, string> = {
  primary: `border border-action-border bg-action-bg text-action-fg ${RAISED} active:bg-action-pressed active:shadow-(--shadow-soft-pressed-solid) night:border-2`,
  secondary: `border border-edge bg-surface-raised text-text ${RAISED} active:bg-surface-inset active:shadow-(--shadow-soft-pressed) night:border-border-strong night:bg-transparent night:hover:bg-state-hover night:active:bg-state-pressed`,
  tonal: `border border-edge bg-accent-muted text-accent-text ${RAISED} active:bg-accent-muted-pressed active:shadow-(--shadow-soft-pressed) night:border-transparent`,
  ghost: 'border border-transparent bg-transparent text-accent-text hover:bg-state-hover active:bg-state-pressed',
  // The confirm step of a delete (that dialog's one primary): a solid red key with its bezel. Night rule 7:
  // large bright fills are reserved for the overdue placard, so in Night it renders like the filled action
  // (a red frame on #1A0000); Trash2 and its verb identify it.
  danger: `border border-status-overdue-border bg-status-overdue-solid text-status-overdue-on-solid ${RAISED} active:shadow-(--shadow-soft-pressed-solid) night:border-2 night:border-action-border night:bg-action-bg night:text-action-fg night:active:bg-action-pressed`,
  // The entry point to a delete (it opens the confirm, which carries the filled danger button): a flat text
  // button in the overdue text colour. Night: red carries no meaning, so it takes action-fg like any
  // action and is told apart by Trash2 and its verb ("Delete record").
  'danger-ghost': 'border border-transparent bg-transparent text-status-overdue-fg hover:bg-state-hover active:bg-state-pressed night:text-action-fg',
}

/** Min height, not a fixed height: a long label (or 1.3x font scale) wraps instead of truncating (DESIGN.md §8). */
const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-12 py-2 text-body',
  lg: 'min-h-14 py-2 text-body-lg',
}

const PADDING: Record<ButtonSize, string> = { md: 'px-5', lg: 'px-6' }

/**
 * Loading without a leading icon: the spinner (20) + gap (8) = 28 px is taken out of the side padding,
 * so the label stays visible and the button keeps its exact width (md 20+20 -> 6+6+28, lg 24+24 -> 10+10+28).
 */
const LOADING_NO_ICON_PADDING: Record<ButtonSize, string> = { md: 'px-1.5', lg: 'px-2.5' }

/** Filled and destructive buttons confirm with a light impact (state grammar). */
const HAPTIC_VARIANTS: ReadonlySet<ButtonVariant> = new Set(['primary', 'danger'])

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    leadingIcon,
    trailingIcon: Trailing,
    loading = false,
    fullWidth = false,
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
        'relative inline-flex max-w-full min-w-22 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-button text-center font-strong select-none',
        transition,
        SIZES[size],
        loading && !Leading ? LOADING_NO_ICON_PADDING[size] : PADDING[size],
        // Disabled is flat: a control that cannot be pressed is not raised.
        inactive ? cn(disabledLook, 'border') : VARIANTS[variant],
        loading && 'cursor-progress',
        fullWidth && 'w-full',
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
