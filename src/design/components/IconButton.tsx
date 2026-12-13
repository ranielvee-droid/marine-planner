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

const VARIANTS: Record<IconButtonVariant, string> = {
  standard: 'bg-transparent text-text border-transparent hover:bg-state-hover active:bg-state-pressed',
  tonal: 'bg-accent-muted text-accent-text border-transparent active:bg-accent-muted-pressed',
  filled: 'bg-action-bg text-action-fg border-action-border active:bg-action-pressed',
  outlined: 'bg-transparent text-text border-border-strong hover:bg-state-hover active:bg-state-pressed',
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
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-button border-2',
        transition,
        size === 'lg' ? 'size-14' : 'size-12',
        disabled ? disabledLook : pressed ? 'border-accent bg-accent-muted text-accent-text active:bg-accent-muted-pressed' : VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {/* Rich tier: a swapped glyph (Eye <-> EyeOff, Copy -> Check) pops in; phones: unchanged. */}
      <SwapIcon icon={Icon} aria-hidden size={size === 'lg' ? ICON_SIZES.lg : ICON_SIZES.md} strokeWidth={ICON_STROKE} />
    </button>
  )
})
