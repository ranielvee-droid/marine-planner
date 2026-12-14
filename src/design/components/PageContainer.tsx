import { forwardRef, type HTMLAttributes } from 'react'

import { cn } from '../cn'
import { pageGridClass, type PageGridColumns } from './pageGrid'

export type PageContainerVariant = 'form' | 'reading' | 'dashboard' | 'wide'

export interface PageContainerProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * The width rule (DESIGN.md Layout, width rule):
   * - `form` (default): forms, settings frames, detail screens; at most 56 rem (`max-w-4xl`).
   * - `reading`: prose (help, rule text, long notes); at most 68ch (`max-w-[68ch]`).
   * - `dashboard`: grids of cards and registers; full width.
   * - `wide`: full width AND the page grid: one column on phones, `columns` columns from 840 dp (expanded;
   *   3 only from 1200 dp). Children are grid items; `col-span-full` spans a row. For tab roots and hubs.
   * Tab roots and hubs use `dashboard` or `wide`, never `form` (polish review #1).
   */
  variant?: PageContainerVariant
  /** `wide` only: the most columns (default 2). */
  columns?: PageGridColumns
  /** Vertical padding (16 compact, 24 from medium). Off for a container that sits under its own header. */
  padY?: boolean
  as?: 'div' | 'section' | 'article'
}

const WIDTH: Record<PageContainerVariant, string> = {
  form: 'max-w-4xl',
  reading: 'max-w-[68ch]',
  dashboard: '',
  wide: '',
}

/**
 * The page frame inside the app shell (or inside a PanelLayout panel). Every variant starts on the app-bar
 * title gutter (16 compact, 24 from medium) and is left-aligned: never centred with `mx-auto`, so the title,
 * the content and the panel edge share one left line. Only the right edge stops at the variant's width.
 */
export const PageContainer = forwardRef<HTMLDivElement, PageContainerProps>(function PageContainer(
  { variant = 'form', columns = 2, padY = true, as = 'div', className, ...rest },
  ref,
) {
  const Tag = as as 'div'
  return (
    <Tag
      ref={ref}
      data-page-container={variant}
      className={cn('w-full min-w-0 px-4 medium:px-6', padY && 'py-4 medium:py-6', WIDTH[variant], variant === 'wide' && pageGridClass(columns), className)}
      {...rest}
    />
  )
})

export interface PageGridProps extends HTMLAttributes<HTMLDivElement> {
  /** Most columns: 2 (default) from 840 dp, or 3 (2 from 840, 3 from 1200). */
  columns?: PageGridColumns
  as?: 'div' | 'section' | 'ul'
}

/** The page grid on its own (inside a `dashboard` PageContainer, a panel or a section). */
export const PageGrid = forwardRef<HTMLDivElement, PageGridProps>(function PageGrid({ columns = 2, as = 'div', className, ...rest }, ref) {
  const Tag = as as 'div'
  return <Tag ref={ref} data-page-grid={columns} className={cn(pageGridClass(columns), className)} {...rest} />
})
