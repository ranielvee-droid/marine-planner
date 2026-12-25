import type { ReactNode } from 'react'

import { cn } from '@/design/cn'

/** A small register: words left, figures right. `strong` marks the row that matters. */
export function DataTable({ caption, head, rows, testId }: { caption: string; head: readonly string[]; rows: readonly { key: string; cells: readonly ReactNode[]; strong?: boolean }[]; testId?: string }) {
  return (
    <div className="overflow-x-auto" data-testid={testId}>
      <table className="w-full border-collapse">
        <caption className="mb-1 text-left text-label font-strong text-text-muted">{caption}</caption>
        <thead>
          <tr className="border-b border-divider">
            {head.map((h, i) => (
              <th key={h} scope="col" className={cn('py-2 text-label font-strong text-text-muted', i ? 'pl-3 text-right' : 'text-left')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={r.key} className={cn(n > 0 && 'border-t border-divider', r.strong && 'bg-accent-muted')}>
              {r.cells.map((c, i) => (
                <td key={i} className={cn('py-2 text-body whitespace-nowrap text-text', i ? 'numerals pl-3 text-right' : 'text-left', r.strong && 'font-strong first:pl-2 last:pr-2')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
