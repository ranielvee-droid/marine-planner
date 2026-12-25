import type { ReactNode } from 'react'

import { HeroArt, Numeral } from '@/design/components'

/** Two or three results of equal weight on the blue panel, each named under its figure. */
export function HeroPair({ items, label, meta, testId }: { items: readonly { value: string; label: string }[]; label: string; meta?: ReactNode; testId?: string }) {
  return (
    <div role="group" aria-label={label} data-readout="" data-testid={testId} className="surface-hero relative isolate flex min-w-0 flex-col justify-end overflow-hidden rounded-inner px-5 py-4.5">
      <HeroArt className="-top-10 -right-12 -z-10 size-44" />
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        {items.map((i) => (
          <div key={i.label} className="flex min-w-0 flex-col">
            <Numeral value={i.value} size="l" className="block tracking-[-0.04em]" />
            <span className="text-body font-strong text-text-muted">{i.label}</span>
          </div>
        ))}
      </div>
      {meta ? <div className="mt-2 text-label text-text-muted">{meta}</div> : null}
    </div>
  )
}
