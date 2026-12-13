import { cn } from '../cn'
import { useChangeCount, useRichMotion } from '../motionTier'

export interface TextSwapProps {
  /** The current words ("Saving…", "Saved"). */
  text: string
  /**
   * Every other label this slot can show. They are laid invisibly in the same grid cell, so the slot
   * is as wide as its longest state and a swap never moves the layout (rich tier only).
   */
  reserve?: readonly string[]
  /** Where shorter states sit inside the reserved width: `start` (default) or `center` (buttons). */
  align?: 'start' | 'center'
  className?: string
}

/**
 * Text state swap (rich tier): when `text` changes after mount, the new words rise 4 px into place
 * over 180 ms ("Back up now" → "Backing up…" → "Backed up"). The words themselves change at once,
 * so screen readers and live regions hear exactly what they heard before. Phones: the bare text.
 */
export function TextSwap({ text, reserve, align = 'start', className }: TextSwapProps) {
  const rich = useRichMotion()
  const swaps = useChangeCount(text)
  if (!rich) return className ? <span className={className}>{text}</span> : <>{text}</>
  const others = (reserve ?? []).filter((label) => label !== text)
  return (
    <span className={cn('inline-grid', align === 'center' ? 'justify-items-center' : 'justify-items-start', className)} data-text-swap="">
      {/* Generated content (not text nodes): the reserved labels never reach textContent or a name. */}
      {others.map((label) => (
        <span key={label} aria-hidden data-label={label} className="invisible [grid-area:1/1] before:content-[attr(data-label)]" />
      ))}
      <span key={swaps} className={cn('[grid-area:1/1]', swaps > 0 && 'motion-text-in')}>
        {text}
      </span>
    </span>
  )
}
