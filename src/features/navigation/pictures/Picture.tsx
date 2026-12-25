import type { ReactNode } from 'react'

import { Card } from '@/design/components'

/**
 * One picture of a tool: a title, the drawing, its controls, and a line that says how to read it. On its own card, or
 * `plain` inside the result's card.
 */
export function Picture({ title, trailing, caption, children, controls, plain = false, testId }: { title: string; trailing?: ReactNode; caption?: ReactNode; children: ReactNode; controls?: ReactNode; plain?: boolean; testId: string }) {
  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-title font-strong text-text">{title}</h3>
        {trailing}
      </div>
      {/* Sideways on a phone the picture and its controls share the height of the screen. */}
      <div className="flex min-w-0 flex-col gap-4 low:flex-row low:items-center">
        <div className="min-w-0 low:flex-1">{children}</div>
        {controls ? <div className="flex min-w-0 flex-col gap-4 low:flex-1">{controls}</div> : null}
      </div>
      {caption ? <p className="text-label text-text-muted">{caption}</p> : null}
    </>
  )
  return plain ? (
    <section aria-label={title} className="flex flex-col gap-4 border-b border-divider pb-4" data-testid={testId}>
      {content}
    </section>
  ) : (
    <Card as="section" aria-label={title} className="flex flex-col gap-4" data-testid={testId}>
      {content}
    </Card>
  )
}
