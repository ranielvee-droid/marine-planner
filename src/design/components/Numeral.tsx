import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { RollingFigures } from './RollingFigures'

export type NumeralSize = 'body' | 'm' | 'l' | 'xl'

export interface NumeralProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The figure, already formatted ("041.5", "12°34.5'N", "1.2"). */
  value: string | number
  /** Unit set in the same run ("°", "kn", "nm", "d"). */
  unit?: string
  /** Qualifier in strong text-muted on the same baseline ("High", "E"). */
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
  const large = size === 'l' || size === 'xl'
  // A word unit ("nm", "kn") is set at half a large figure's size; a sign ("°") keeps it.
  const wordUnit = large && unit !== undefined && /^[a-z]/i.test(unit)
  return (
    <span className={cn('inline-flex items-baseline gap-2', className)} {...rest}>
      <span
        className={cn(large ? null : 'numerals', 'text-numeral-fg', SIZE[size], maxChars && 'inline-block')}
        style={maxChars ? { minWidth: `${maxChars}ch`, ...style } : style}
      >
        <RollingFigures text={String(value)} />
        {unit ? <span className={wordUnit ? 'ml-1.5 text-[0.5em]' : size === 'body' ? 'ml-0.5' : large ? undefined : 'ml-1'}>{unit}</span> : null}
      </span>
      {qualifier ? <span className={cn('font-strong text-text-muted', size === 'xl' ? 'text-title' : 'text-body-lg')}>{qualifier}</span> : null}
    </span>
  )
}
