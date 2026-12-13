import { cn } from '../cn'
import { Check, CircleCheck, ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'
import { useChangedSinceMount, useRichMotion } from '../motionTier'

type GlyphProps = Omit<React.ComponentProps<LucideIcon>, 'ref'>

export interface SwapIconProps extends GlyphProps {
  icon: LucideIcon
  /** Never animate (frequent UI such as the theme control): renders `<Icon {...props} />`. */
  still?: boolean
}

/**
 * A Lucide glyph that animates when it is swapped for another after mount (rich tier only): a Check
 * draws itself, any other glyph crossfades in from a 2 px blur over 120 ms (Eye <-> EyeOff,
 * Copy -> Check; Night: opacity only).
 * On phones, and before the first swap, it renders exactly `<Icon {...props} />`.
 */
export function SwapIcon({ icon: Icon, still = false, className, ...props }: SwapIconProps) {
  const rich = useRichMotion() && !still
  const swapped = useChangedSinceMount(Icon)
  const motionClass = rich && swapped ? (Icon === Check ? 'motion-check-draw' : 'motion-swap') : undefined
  return <Icon className={motionClass ? cn(className, motionClass) : className} {...props} />
}

export interface CheckMarkProps extends GlyphProps {
  /** Whether the check shows (a checked box, a selected row). Renders nothing when false. */
  shown?: boolean
  /** Never draw (frequent UI: row selection, the theme control). */
  still?: boolean
}

/**
 * The selection Check (checkbox, filter pill, segment, selected row). Rich tier: when it appears after
 * mount (the user checked or selected something) it draws itself over 180 ms; a check that is already
 * there when the screen opens just shows. Phones: exactly `<Check {...props} />`.
 */
export function CheckMark({ shown = true, still = false, className, ...props }: CheckMarkProps) {
  const rich = useRichMotion() && !still
  const changed = useChangedSinceMount(shown)
  if (!shown) return null
  const draw = rich && changed
  return <Check className={draw ? cn(className, 'motion-check-draw') : className} {...props} />
}

export interface SuccessCheckProps extends GlyphProps {
  /**
   * `ok` (default): the status-ok token (red-only in Night by design). `inherit`: currentColor, for a
   * success glyph on another surface (the inverse snackbar).
   */
  tone?: 'ok' | 'inherit'
  /** Draw on mount (rich tier). False when the success was already true when the screen opened. */
  animate?: boolean
}

/**
 * The success glyph: CircleCheck in `status-ok-fg`. Rich tier: drawn on mount, the ring from 12
 * o'clock then the tick, 240 ms in all (backup written, export done, PIN set, checklist saved). Mount
 * it when the success happens. Phones and reduced motion: the static CircleCheck, unchanged.
 * Decorative (aria-hidden): the words next to it, or the toast, say what succeeded.
 */
export function SuccessCheck({ tone = 'ok', animate = true, size = ICON_SIZES.md, strokeWidth = ICON_STROKE, className, ...props }: SuccessCheckProps) {
  const rich = useRichMotion()
  return (
    <CircleCheck
      aria-hidden
      size={size}
      strokeWidth={strokeWidth}
      className={cn(tone === 'ok' && 'text-status-ok-fg', rich && animate && 'motion-success-draw', className)}
      {...props}
    />
  )
}
