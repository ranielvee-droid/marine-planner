import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { useChangeCount, useRichMotion } from '../motionTier'

export type NumeralSize = 'body' | 'm' | 'l' | 'xl'

export interface NumeralProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The figure, already formatted ("041.5", "12°34.5'N", "1.2"). */
  value: string | number
  /** Unit set in the same mono string ("°", "kn", "nm", "d"). */
  unit?: string
  /** Qualifier in body-lg strong text-muted on the same baseline ("HIGH", "E"). */
  qualifier?: string
  size?: NumeralSize
  /** Fix the value box to this many characters so a changing figure never shifts layout. */
  maxChars?: number
}

const SIZE: Record<NumeralSize, string> = {
  body: 'text-body',
  m: 'text-numeral-m',
  l: 'text-numeral-l font-figure-display',
  xl: 'text-numeral-xl font-figure-display',
}

/**
 * A figure in the numeral face: tabular, slashed zero, never italic, numeral-fg. Rich tier (tablets):
 * when the value changes after mount it rolls up into place over 240 ms (the number tick); the text
 * itself changes at once. Phones: unchanged.
 */
export function Numeral({ value, unit, qualifier, size = 'body', maxChars, className, style, ...rest }: NumeralProps) {
  const rich = useRichMotion()
  const ticks = useChangeCount(String(value))
  const tick = rich && ticks > 0
  return (
    <span className={cn('inline-flex items-baseline gap-2', className)} {...rest}>
      <span
        key={tick ? ticks : undefined}
        className={cn('numerals text-numeral-fg', SIZE[size], maxChars && 'inline-block text-right', tick && 'motion-tick')}
        style={maxChars ? { width: `${maxChars}ch`, ...style } : style}
      >
        {value}
        {unit ? <span className={cn(size === 'body' ? 'ml-0.5' : 'ml-1')}>{unit}</span> : null}
      </span>
      {qualifier ? <span className="text-body-lg font-strong text-text-muted">{qualifier}</span> : null}
    </span>
  )
}
