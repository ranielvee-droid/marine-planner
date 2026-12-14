import { useId, type HTMLAttributes, type ReactNode } from 'react'

import { cn } from '../cn'
import { Numeral, type NumeralSize } from './Numeral'

export interface ReadoutProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** The figure, already formatted ("1.2", "42", "041.5"). Invalid input shows "—" (pass it). */
  value: string | number
  /** Unit in the same mono string ("°", "d", "kn"). */
  unit?: string
  /** Qualifier on the value's baseline ("HIGH", "E"). */
  qualifier?: string
  /** `xl` (default, the primary result) or `l` (a secondary result, a countdown). */
  size?: Extract<NumeralSize, 'l' | 'xl'>
  /** Fix the value box to this many characters, so a changing result never shifts the layout. */
  maxChars?: number
  /** What the figure is ("Gyro error", "Contract days left"). Named under the ledger line, not above the value. */
  label?: ReactNode
  /** The status placard (a StatusChip), on the label line, trailing. */
  status?: ReactNode
  /** One short meta line ("From 3 sights", "At 14:05 UTC"). Use separate facts, never " · " joiners. */
  meta?: ReactNode
  /**
   * The instrument well (soft-surface.md §6): value, ledger and status line sit in one recessed panel
   * (`surface-inset`, radius 10, padding 12 x 16, inset shadow, 1 dp hairline). One well per Readout.
   * Night: no well, no shadow.
   */
  instrumentWell?: boolean
  /** Working: the disclosure under the Readout ("View working" and its table). Outside the well. */
  children?: ReactNode
  as?: 'div' | 'section'
}

/**
 * The Readout (DESIGN.md §11), the signature figure: the value line (numeral-xl, unit and qualifier on one
 * baseline), a 1 dp ledger line, then the label with the status placard and a meta line, then the working.
 * The label names the figure under the ledger, like an instrument's legend, so there is no eyebrow above
 * the value (craft rule D3). The group is named by the label for screen readers.
 */
export function Readout({
  value,
  unit,
  qualifier,
  size = 'xl',
  maxChars,
  label,
  status,
  meta,
  instrumentWell = false,
  children,
  as = 'div',
  className,
  ...rest
}: ReadoutProps) {
  const Tag = as as 'div'
  const labelId = useId()
  return (
    <Tag role="group" aria-labelledby={label ? labelId : undefined} data-readout="" className={cn('flex min-w-0 flex-col', className)} {...rest}>
      <div
        data-instrument-well={instrumentWell || undefined}
        className={cn(
          'flex min-h-24 min-w-0 flex-col justify-end',
          instrumentWell &&
            'rounded-[10px] border border-border bg-surface-inset px-4 py-3 shadow-(--shadow-soft-inset) night:rounded-none night:border-0 night:bg-transparent night:p-0',
        )}
      >
        <Numeral value={value} unit={unit} qualifier={qualifier} size={size} maxChars={maxChars} />
        <div aria-hidden className="my-2 h-px w-full bg-divider" />
        {label || status ? (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {label ? (
              <span id={labelId} className="min-w-0 text-body font-strong text-text">
                {label}
              </span>
            ) : (
              <span />
            )}
            {status ? <span className="flex shrink-0 items-center gap-2">{status}</span> : null}
          </div>
        ) : null}
        {meta ? <div className="mt-1 text-label text-text-muted">{meta}</div> : null}
      </div>
      {children ? <div className="mt-2">{children}</div> : null}
    </Tag>
  )
}
