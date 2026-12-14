import { useMemo, useState, type HTMLAttributes, type ReactNode } from 'react'

import { cn } from '@/design/cn'

import { PageTitleContext, PageTitleValueContext, usePageTitle, type PageTitleApi, type PageTitleOverride, type UsePageTitleOptions } from './pageTitleContext'

let nextToken = 1

/**
 * Mounted by AppShell around its content. An override lives as long as the screen that set it: it is
 * cleared when that screen unmounts, when its title becomes empty, or when two panels fit again.
 */
export function PageTitleProvider({ children }: { children: (override: string | null) => ReactNode }) {
  const [override, setOverride] = useState<PageTitleOverride | null>(null)
  const api = useMemo<PageTitleApi>(
    () => ({
      set: (title) => {
        const token = nextToken++
        setOverride({ token, title })
        return token
      },
      clear: (token) => setOverride((prev) => (prev?.token === token ? null : prev)),
    }),
    [],
  )
  const title = override?.title ?? null
  return (
    <PageTitleContext.Provider value={api}>
      <PageTitleValueContext.Provider value={title}>{children(title)}</PageTitleValueContext.Provider>
    </PageTitleContext.Provider>
  )
}

export interface DetailTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  /** The record name: the detail's heading, and the app-bar title while one panel fits. */
  children: string
  as?: 'h1' | 'h2'
  /** See `usePageTitle`. */
  when?: UsePageTitleOptions['when']
}

/**
 * A detail screen's large title that hands itself to the app bar on single-pane layouts (and renders
 * nothing there), and is the detail's own `data-detail-heading` beside a list. Default look: `headline`.
 */
export function DetailTitle({ children, as: Tag = 'h2', when, className, ...rest }: DetailTitleProps) {
  const barOwnsTitle = usePageTitle(children, { when })
  if (barOwnsTitle) return null
  return (
    <Tag data-detail-heading="" className={cn('text-headline font-strong text-balance text-text', className)} {...rest}>
      {children}
    </Tag>
  )
}
