import { useId, type HTMLAttributes, type ReactNode } from 'react'

import { cn } from '../cn'
import { HeroArt } from './HeroArt'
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
  /** What the figure is ("Gyro error", "Contract days left"). Named under the value, not above it. */
  label?: ReactNode
  /** The status placard (a StatusChip), on the label line, trailing. */
  status?: ReactNode
  /** One short meta line ("From 3 sights", "At 14:05 UTC"). Use separate facts, never " · " joiners. */
  meta?: ReactNode
  /**
   * A panel of its own for the value and its label: `true` the pale well (nothing worked out yet), `hero` the
   * blue gradient panel (the one result of a screen).
   */
  instrumentWell?: boolean | 'hero'
  /** Working: the disclosure under the Readout ("View working" and its table). Outside the well. */
  children?: ReactNode
  as?: 'div' | 'section'
}

/**
 * The Readout, the signature figure: the value line (numeral-xl, unit and qualifier on one baseline), then its
 * name with the status placard, a meta line and the working. The label sits under the value like an
 * instrument's legend, so there is no eyebrow above it (craft rule D3). It names the group for screen readers.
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
          'flex min-w-0 flex-col justify-end',
          instrumentWell && 'rounded-inner px-4 py-3.5',
          instrumentWell === true && 'bg-surface-inset',
          instrumentWell === 'hero' && 'surface-hero relative isolate overflow-hidden px-5 py-4.5',
        )}
      >
        <Numeral value={value} unit={unit} qualifier={qualifier} size={size} maxChars={maxChars} />
        {label || status ? (
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {label ? (
              <span id={labelId} className="min-w-0 text-body font-strong text-text-muted">
                {label}
              </span>
            ) : (
              <span />
            )}
            {status ? <span className="flex shrink-0 items-center gap-2">{status}</span> : null}
          </div>
        ) : null}
        {meta ? <div className="mt-0.5 text-label text-text-muted">{meta}</div> : null}
        {instrumentWell === 'hero' ? <HeroArt className="-top-10 -right-12 -z-10 size-44" /> : null}
      </div>
      {children ? <div className="mt-2">{children}</div> : null}
    </Tag>
  )
}
