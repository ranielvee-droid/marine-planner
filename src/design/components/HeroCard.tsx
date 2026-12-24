import { forwardRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'

import { cn } from '../cn'
import { Figures } from './Figures'
import { HeroArt } from './HeroArt'

export interface HeroCardProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section'
  /** The compass line art in the top-right corner (default true). */
  art?: boolean
  /** The whole card is one target (role=button, Enter and Space). Put no other control inside. */
  onOpen?: () => void
}

/**
 * The one blue card of a screen: the thing the officer opened the screen for (the contract, the result of a
 * calculation). At most one per screen. Text on it is `on-hero` or `on-hero-muted`, never an accent colour.
 */
export const HeroCard = forwardRef<HTMLElement, HeroCardProps>(function HeroCard({ as = 'section', art = true, onOpen, className, children, ...rest }, ref) {
  const Tag = as as 'section'
  const interactive = Boolean(onOpen)
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onOpen?.()
  }
  return (
    <Tag
      ref={ref}
      data-surface="hero"
      data-interactive={interactive || undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onOpen}
      onKeyDown={interactive ? onKeyDown : undefined}
      className={cn(
        'surface-hero relative isolate overflow-hidden rounded-card p-5 shadow-(--shadow-hero) medium:p-6',
        interactive && 'cursor-pointer text-left active:brightness-95',
        className,
      )}
      {...rest}
    >
      {art ? <HeroArt className="-top-16 -right-14 -z-10 size-60" /> : null}
      {children}
    </Tag>
  )
})

export interface HeroProgressProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  value: number
  max: number
  /** Accessible name ("Contract progress"). */
  label: string
  /** Spoken value ("Day 41 of 180"). */
  valueText: string
  /** End labels under the track (start date, end date). */
  start?: ReactNode
  end?: ReactNode
}

/**
 * A slider-shaped meter on the blue card: a white bar with a round knob at today. It shows a position and
 * cannot be dragged, so it is a progressbar to assistive tech and takes no focus.
 */
export function HeroProgress({ value, max, label, valueText, start, end, className, ...rest }: HeroProgressProps) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  return (
    <div className={cn('min-w-0', className)} {...rest}>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.max(0, Math.min(max, value))} aria-valuetext={valueText} className="relative h-7">
        <div className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 rounded-pill bg-hero-track" />
        {/* The knob travels inside the track: half a knob (14) is kept clear at both ends. */}
        <div className="absolute top-1/2 left-0 h-3 -translate-y-1/2 rounded-pill bg-on-hero" style={{ width: `calc(14px + (100% - 28px) * ${pct / 100})` }} />
        <div className="absolute top-0 size-7 rounded-full border-[7px] border-on-hero bg-accent shadow-(--shadow-soft-raised-1)" style={{ left: `calc((100% - 28px) * ${pct / 100})` }} data-testid="hero-knob" />
      </div>
      {start || end ? (
        <div className="mt-1.5 flex justify-between gap-3 text-label text-on-hero-muted">
          <span className="min-w-0">{typeof start === 'string' ? <Figures text={start} /> : start}</span>
          <span className="min-w-0 text-right">{typeof end === 'string' ? <Figures text={end} /> : end}</span>
        </div>
      ) : null}
    </div>
  )
}
