import { forwardRef, type HTMLAttributes } from 'react'

import { cn } from '../cn'

export type PageContainerVariant = 'form' | 'reading' | 'dashboard'

export interface PageContainerProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * The width rule (DESIGN.md Layout, width rule):
   * - `form` (default): forms, settings frames, detail screens; at most 56 rem (`max-w-4xl`).
   * - `reading`: prose (help, rule text, long notes); at most 68ch (`max-w-[68ch]`).
   * - `dashboard`: grids of cards and registers; full width.
   */
  variant?: PageContainerVariant
  /** Vertical padding (16 compact, 24 from medium). Off for a container that sits under its own header. */
  padY?: boolean
  as?: 'div' | 'section' | 'article'
}

const WIDTH: Record<PageContainerVariant, string> = {
  form: 'max-w-4xl',
  reading: 'max-w-[68ch]',
  dashboard: '',
}

/**
 * The page frame inside the app shell (or inside a PanelLayout panel). Every variant starts on the app-bar
 * title gutter (16 compact, 24 from medium) and is left-aligned: never centred with `mx-auto`, so the title,
 * the content and the panel edge share one left line. Only the right edge stops at the variant's width.
 */
export const PageContainer = forwardRef<HTMLDivElement, PageContainerProps>(function PageContainer(
  { variant = 'form', padY = true, as = 'div', className, ...rest },
  ref,
) {
  const Tag = as as 'div'
  return (
    <Tag
      ref={ref}
      data-page-container={variant}
      className={cn('w-full min-w-0 px-4 medium:px-6', padY && 'py-4 medium:py-6', WIDTH[variant], className)}
      {...rest}
    />
  )
})
