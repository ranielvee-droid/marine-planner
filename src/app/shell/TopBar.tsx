import type { ReactNode, Ref } from 'react'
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
  /** Trailing actions (theme switcher, settings, offline badge). */
  trailing?: ReactNode
  /** Content scrolls under the bar: surface + hairline (+ Day shadow). */
  scrolled?: boolean
  /** Phone title (title 21) vs tablet title (headline 24). */
  size?: 'compact' | 'regular'
}

/**
 * App bar: 64 dp + top inset. `bg` at scroll top; `surface` + 1 dp border once content scrolls
 * under it. Long titles wrap onto a second line instead of being cut.
 */
export function TopBar({ title, titleRef, onBack, trailing, scrolled = false, size = 'compact' }: TopBarProps) {
  const { t } = useTranslation()
  return (
    <header
      data-testid="top-bar"
      className={cn(
        'z-30 shrink-0 border-b pt-safe px-safe transition-colors duration-(--duration-1) ease-out',
        scrolled ? 'border-border bg-surface shadow-(--shadow-1)' : 'border-transparent bg-bg',
      )}
    >
      <div className={cn('flex min-h-16 items-center gap-2', size === 'compact' ? 'px-2' : 'px-4')}>
        {onBack ? <IconButton icon={ArrowLeft} label={t('shell:nav.back')} size="lg" onClick={onBack} /> : null}
        <h1
          ref={titleRef}
          // Programmatic focus target only (not in the tab order); it shows no ring.
          tabIndex={-1}
          className={cn(
            'min-w-0 flex-1 py-2 font-strong break-words text-text outline-none',
            size === 'compact' ? 'text-title' : 'text-headline',
            !onBack && (size === 'compact' ? 'pl-2' : 'pl-0'),
          )}
        >
          {title}
        </h1>
        {trailing ? <div className="flex shrink-0 items-center gap-2">{trailing}</div> : null}
      </div>
    </header>
  )
}
