import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { RollingFigures } from './RollingFigures'

export type NumeralSize = 'body' | 'm' | 'l' | 'xl'

export interface NumeralProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The figure, already formatted ("041.5", "12°34.5'N", "1.2"). */
  value: string | number
  /** Unit set in the same run ("°", "kn", "nm", "d"). */
  unit?: string
  /** Qualifier in body-lg strong text-muted on the same baseline ("HIGH", "E"). */
  qualifier?: string
  size?: NumeralSize
  /** Reserve room for this many characters so a changing figure never shifts what follows it. */
  maxChars?: number
}

const SIZE: Record<NumeralSize, string> = {
  body: 'text-body',
  m: 'text-numeral-m',
  l: 'numerals-display text-numeral-l',
  xl: 'numerals-display text-numeral-xl',
}

/**
 * A figure: tabular, never italic, numeral-fg; large ones in the display cut. Rich tier (tablets):
 * when the value changes after mount its changed digits roll into place (RollingFigures). Phones: unchanged.
 */
export function Numeral({ value, unit, qualifier, size = 'body', maxChars, className, style, ...rest }: NumeralProps) {
  return (
    <span className={cn('inline-flex items-baseline gap-2', className)} {...rest}>
      <span
        className={cn(size === 'l' || size === 'xl' ? null : 'numerals', 'text-numeral-fg', SIZE[size], maxChars && 'inline-block')}
        style={maxChars ? { minWidth: `${maxChars}ch`, ...style } : style}
      >
        <RollingFigures text={String(value)} />
        {unit ? <span className={cn(size === 'body' ? 'ml-0.5' : 'ml-1')}>{unit}</span> : null}
      </span>
      {qualifier ? <span className="text-body-lg font-strong text-text-muted">{qualifier}</span> : null}
    </span>
  )
}
