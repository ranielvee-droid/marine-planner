import { isValidElement, type HTMLAttributes, type ReactNode } from 'react'

import { cn } from '../cn'
import { keepTogether } from './figureRuns'

export interface Fact {
  /** Optional label ("GRT", "Expires"); shown before the value in `text-muted`. */
  label?: ReactNode
  value: ReactNode
  /** Set the value in the numeral face (IMO, GRT, counts, dates in data lines). */
  numeric?: boolean
  /** Stable key. */
  id?: string
}

/** A fact is a `Fact`, or a bare node/string; null, undefined, false and '' are skipped. */
export type FactInput = Fact | ReactNode

export interface FactListProps extends Omit<HTMLAttributes<HTMLUListElement>, 'children'> {
  facts: readonly FactInput[]
  /**
   * `wrap` (default): one line of separate facts that wraps between facts, never inside one (16 dp apart,
   * no dot joiners). `stack`: one fact per line.
   */
  layout?: 'wrap' | 'stack'
  /** `label` (14, a supporting line under a row title) or `body` (16). */
  size?: 'label' | 'body'
}

function isFact(input: FactInput): input is Fact {
  return typeof input === 'object' && input !== null && !isValidElement(input) && !Array.isArray(input) && 'value' in input
}

/**
 * Facts laid out apart instead of joined with " · " (craft rule D2): "Bulk carrier · 32,000 GRT · 9,000 kW"
 * becomes three facts. Each fact is one unbreakable unit (a number keeps its unit, a date its parts), and
 * facts wrap between each other. A list (`ul`), so a screen reader announces how many facts there are.
 *
 *   <FactList facts={[ship.type, { label: 'GRT', value: '32,000', numeric: true }, cert.number && { value: cert.number, numeric: true }]} />
 */
export function FactList({ facts, layout = 'wrap', size = 'label', className, ...rest }: FactListProps) {
  const items = facts.filter((fact) => fact !== null && fact !== undefined && fact !== false && fact !== '')
  if (items.length === 0) return null
  return (
    <ul
      data-fact-list={layout}
      className={cn(
        'm-0 flex list-none p-0 text-text-muted',
        size === 'label' ? 'text-label' : 'text-body',
        layout === 'wrap' ? 'flex-wrap items-baseline gap-x-4 gap-y-0.5' : 'flex-col gap-0.5',
        className,
      )}
      {...rest}
    >
      {items.map((input, index) => {
        if (!isFact(input)) {
          return (
            <li key={index} className="min-w-0">
              {typeof input === 'string' ? keepTogether(input) : input}
            </li>
          )
        }
        const value = typeof input.value === 'string' ? keepTogether(input.value) : input.value
        return (
          <li key={input.id ?? index} className="inline-flex min-w-0 items-baseline gap-1.5">
            {input.label ? <span className="font-strong">{input.label}</span> : null}
            <span className={cn('text-text', input.numeric && 'numerals')}>{value}</span>
          </li>
        )
      })}
    </ul>
  )
}
