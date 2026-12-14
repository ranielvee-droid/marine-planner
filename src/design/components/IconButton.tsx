import { forwardRef, type ButtonHTMLAttributes } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'
import { SwapIcon } from './MotionGlyph'
import { disabledLook, transition } from './styles'

export type IconButtonVariant = 'standard' | 'tonal' | 'filled' | 'outlined'

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> {
  icon: LucideIcon
  /** Required accessible name (icon-only control). Also used as the tooltip title for DeX pointers. */
  label: string
  variant?: IconButtonVariant
  /** md: 48 dp target with a 24 icon; lg: 56 dp with a 28 icon (app bar). */
  size?: 'md' | 'lg'
  /** Selected/toggled state (e.g. a filter). Rendered as aria-pressed. */
  pressed?: boolean
}

// standard is flat (a text-like action). tonal, filled and outlined are keys, raised like Button's tonal,
// primary and secondary (soft-surface.md §6); Night keeps its frames and fills.
const KEY_RAISED = 'shadow-(--shadow-soft-raised-1) hover:shadow-(--shadow-soft-raised-2)'
const VARIANTS: Record<IconButtonVariant, string> = {
  standard: 'border-2 border-transparent bg-transparent text-text hover:bg-state-hover active:bg-state-pressed',
  tonal: `border border-edge bg-accent-muted text-accent-text ${KEY_RAISED} active:bg-accent-muted-pressed active:shadow-(--shadow-soft-pressed) night:border-2 night:border-transparent`,
  filled: `border border-action-border bg-action-bg text-action-fg ${KEY_RAISED} active:bg-action-pressed active:shadow-(--shadow-soft-pressed-solid) night:border-2`,
  outlined: `border border-edge bg-surface-raised text-text ${KEY_RAISED} active:bg-surface-inset active:shadow-(--shadow-soft-pressed) night:border-2 night:border-border-strong night:bg-transparent night:hover:bg-state-hover night:active:bg-state-pressed`,
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant = 'standard', size = 'md', pressed, disabled, type = 'button', className, title, ...rest },
  ref,
) {
  if (!label || !label.trim()) {
    // Type-level requirement plus a loud runtime check: an icon-only button without a name is unusable with TalkBack.
    console.error('IconButton: `label` (the aria-label) is required for icon-only buttons.')
  }
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title ?? label}
      aria-pressed={pressed}
      disabled={disabled}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-button',
        transition,
        size === 'lg' ? 'size-14' : 'size-12',
        disabled
          ? // Disabled means flat: a standard (text-like) button keeps no surface at all, only the disabled
            // glyph colour; keys keep the flat disabled fill, never a shadow (soft-surface.md §6).
            variant === 'standard'
            ? 'cursor-not-allowed border-2 border-transparent bg-transparent text-disabled-fg'
            : cn(disabledLook, 'border-2')
          : pressed
            ? 'border-2 border-accent bg-accent-muted text-accent-text active:bg-accent-muted-pressed'
            : VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {/* Rich tier: a swapped glyph (Eye <-> EyeOff, Copy -> Check) pops in; phones: unchanged. */}
      <SwapIcon icon={Icon} aria-hidden size={size === 'lg' ? ICON_SIZES.lg : ICON_SIZES.md} strokeWidth={ICON_STROKE} />
    </button>
  )
})
