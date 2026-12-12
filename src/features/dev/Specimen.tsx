import type { ReactNode } from 'react'

import { cn } from '@/design/cn'

/** One labelled specimen in the gallery. The label is plain caption text, not a kicker. */
export function Specimen({ label, children, className, stretch = false }: { label: string; children: ReactNode; className?: string; stretch?: boolean }) {
  return (
    <figure className={cn('m-0 flex min-w-0 flex-col gap-2', className)}>
      <figcaption className="text-label text-text-muted">{label}</figcaption>
      <div className={cn('flex min-w-0 gap-2', stretch ? 'flex-col items-stretch' : 'flex-wrap items-center')}>{children}</div>
    </figure>
  )
}

/** A gallery section: heading + a responsive grid of specimens. */
export function GallerySection({ id, title, children, columns = 2 }: { id: string; title: string; children: ReactNode; columns?: 1 | 2 | 3 }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20 border-t border-divider pt-6">
      <h2 id={`${id}-title`} className="mb-4 text-headline font-strong text-text">
        {title}
      </h2>
      <div
        className={cn(
          'grid grid-cols-1 gap-6',
          columns >= 2 && 'medium:grid-cols-2',
          columns === 3 && 'wide:grid-cols-3',
        )}
      >
        {children}
      </div>
    </section>
  )
}

const DATE_OR_TIME = /(\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?)/

/** Sample text with its ISO dates kept on one line: a figure never breaks at its hyphens (DESIGN.md §8). */
export function NoBreakDates({ text }: { text: string }) {
  return (
    <>
      {text.split(DATE_OR_TIME).map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  )
}
