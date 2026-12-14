import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { IconButton } from '@/design/components'
import { ArrowLeft } from '@/design/icons'

export interface TopBarProps {
  title: ReactNode
  /** Shows the leading Back arrow. */
  onBack?: () => void
  /** The title heading: AppShell moves focus here on a new path. */
  titleRef?: Ref<HTMLHeadingElement>
  /** Trailing actions (theme switcher, settings). */
  trailing?: ReactNode
  /** Content scrolls under the bar: a 1 dp divider appears (the bar stays flat on `bg`, no shadow). */
  scrolled?: boolean
  /** Phone title (title 21) vs tablet title (headline 24). */
  size?: 'compact' | 'regular'
  /**
   * Two-row bar (DESIGN.md Top app bar): a 64 dp control row (Back, spacer, trailing) over a 48 dp
   * title row in `headline`, so a sub-screen title gets the full width and never crowds the controls.
   * Default: on for compact bars with Back; root tabs keep one row, unless a title word cannot fit beside
   * the controls (large font scale, a long translation), when the bar drops to two rows by itself.
   */
  twoRow?: boolean
}

/** Titles break between words only: balanced lines, never mid-word, never hyphenated. */
const TITLE_WRAP = 'text-balance [overflow-wrap:normal] hyphens-none'

/**
 * App bar: 64 dp + top inset (two-row: 64 + 48). Flat on `bg`; a 1 dp `divider` once content scrolls
 * under it. Edges: the compact control row is inset 4 so the 56 dp icon buttons put
 * their glyphs on the 16 dp content gutter; a one-row title starts on that gutter (16 compact, 24
 * from medium), matching PageContainer.
 */
export function TopBar({ title, titleRef, onBack, trailing, scrolled = false, size = 'compact', twoRow }: TopBarProps) {
  const { t } = useTranslation()
  const compact = size === 'compact'
  const headerRef = useRef<HTMLElement>(null)
  const titleText = typeof title === 'string' ? title : ''
  // The title (and header width) at which a one-row title overflowed, i.e. a word wider than its slot.
  // The bar stays two-row for that title until the header gets wider than that.
  const [overflow, setOverflow] = useState<{ title: string; width: number } | null>(null)
  const preferStacked = twoRow ?? (compact && Boolean(onBack))
  const overflowing = overflow !== null && overflow.title === titleText
  const stacked = preferStacked || overflowing

  useLayoutEffect(() => {
    if (preferStacked) return
    const header = headerRef.current
    if (!header) return
    const check = (): void => {
      const width = header.clientWidth
      if (overflowing) {
        if (overflow && width > overflow.width) setOverflow(null)
        return
      }
      const h1 = header.querySelector('h1')
      if (h1 && h1.clientWidth > 0 && h1.scrollWidth > h1.clientWidth + 1) setOverflow({ title: titleText, width })
    }
    check()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(check)
    observer.observe(header)
    return () => observer.disconnect()
  }, [preferStacked, overflowing, overflow, titleText])
  const back = onBack ? <IconButton icon={ArrowLeft} label={t('shell:nav.back')} size="lg" onClick={onBack} /> : null
  const trailingNode = trailing ? (
    <div data-testid="top-bar-trailing" className="flex shrink-0 items-center gap-2">
      {trailing}
    </div>
  ) : null
  const heading = (className: string) => (
    <h1
      ref={titleRef}
      // Programmatic focus target only (not in the tab order); it shows no ring.
      tabIndex={-1}
      className={cn('min-w-0 font-strong text-text outline-none', TITLE_WRAP, className)}
    >
      {title}
    </h1>
  )
  return (
    <header
      ref={headerRef}
      data-testid="top-bar"
      data-rows={stacked ? 2 : 1}
      className={cn(
        'z-30 shrink-0 border-b pt-safe px-safe transition-colors duration-(--duration-1) ease-out',
        // Flat on the panel (soft-surface.md §5b): once content scrolls under it, a 1 dp divider, no shadow.
        scrolled ? 'border-divider bg-bg' : 'border-transparent bg-bg',
      )}
    >
      {stacked ? (
        <>
          <div className={cn('flex min-h-16 items-center gap-2', compact ? 'px-1' : 'px-3')}>
            {back}
            <div className="min-w-0 flex-1" />
            {trailingNode}
          </div>
          {heading(cn('min-h-12 pt-2 pb-2 text-headline', compact ? 'px-4' : 'px-6'))}
        </>
      ) : (
        <div className={cn('flex min-h-16 items-center gap-2', compact ? 'px-1' : 'px-3')}>
          {back}
          {heading(cn('flex-1 py-2', compact ? 'text-title' : 'text-headline', !onBack && 'pl-3'))}
          {trailingNode}
        </div>
      )}
    </header>
  )
}
