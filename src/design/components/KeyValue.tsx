import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from '../cn'

export interface KeyValueRow {
  label: ReactNode
  value: ReactNode
  /** Figures (IMO, MMSI, dates): numeral face. */
  numeric?: boolean
  /** Optional stable key. */
  id?: string
}

export interface KeyValueProps extends HTMLAttributes<HTMLDListElement> {
  rows: readonly KeyValueRow[]
  /** Text shown for an empty value (pass the translated "Not set"). */
  emptyText?: ReactNode
  /** stacked: label above value (phone); inline: label left, value right (default from medium). */
  layout?: 'auto' | 'stacked' | 'inline'
  /**
   * Side-by-side rows are capped at 28 rem (`max-w-md`, default `cap`) so a label and its value never sit
   * a whole tablet width apart. `full` lets them span the container (a narrow column that is already
   * the right width, a table-like card the caller sizes itself).
   */
  width?: 'cap' | 'full'
}

/** Particulars: label/value rows with 1 dp dividers. */
export function KeyValue({ rows, emptyText, layout = 'auto', width = 'cap', className, ...rest }: KeyValueProps) {
  const capped = width === 'cap' && layout !== 'stacked'
  return (
    <dl className={cn('m-0 flex flex-col', capped && (layout === 'inline' ? 'max-w-md' : 'medium:max-w-md'), className)} {...rest}>
      {rows.map((row, index) => {
        const empty = row.value === null || row.value === undefined || row.value === ''
        return (
          <div
            key={row.id ?? index}
            className={cn(
              'flex min-h-12 gap-x-4 gap-y-0.5 border-divider py-2',
              index > 0 && 'border-t',
              layout === 'stacked' && 'flex-col justify-center',
              // Side by side, label and value share one text baseline (craft rule C10).
              layout === 'inline' && 'items-baseline justify-between',
              layout === 'auto' && 'flex-col justify-center medium:flex-row medium:items-baseline medium:justify-between',
            )}
          >
            <dt className="text-label font-strong text-text-muted">{row.label}</dt>
            <dd className={cn('m-0 text-body break-words medium:text-right', empty ? 'text-text-muted' : 'text-text', row.numeric && !empty && 'numerals text-numeral-fg')}>
              {empty ? emptyText : row.value}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
