import { useId, type ReactNode } from 'react'

import { cn } from '../cn'
import { Figures } from './Figures'

export interface SliderProps {
  /** What the slider sets. Always shown, unless `hideLabel`. */
  label: string
  hideLabel?: boolean
  min: number
  max: number
  step?: number
  value: number
  onChange: (value: number) => void
  /** Called once when the finger lifts or a key is released. */
  onCommit?: () => void
  /** The value in words ("045°, on her starboard bow"); read out and shown at the end of the label line. */
  valueText: string
  /** Where the filled part starts: at `min` (default), or at a middle value (a side to side slider). */
  origin?: number
  /** Marks under the track, as values. */
  ticks?: readonly number[]
  disabled?: boolean
  /** Something between the label line and the track. */
  children?: ReactNode
  className?: string
  'data-testid'?: string
}

const THUMB = 28

/**
 * A native range input with the look of the kit: 48 dp high to touch, a 28 dp white thumb with a blue ring, and the
 * value in words beside the label. Arrow keys step, Home and End go to the ends.
 */
export function Slider({ label, hideLabel = false, min, max, step = 1, value, onChange, onCommit, valueText, origin = min, ticks, disabled, children, className, 'data-testid': testId }: SliderProps) {
  const id = useId()
  const share = (v: number): number => (max === min ? 0 : (Math.max(min, Math.min(max, v)) - min) / (max - min))
  // The thumb's centre runs from half its width to the same distance from the other end.
  const at = (v: number): string => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${share(v)})`
  const [from, to] = value >= origin ? [origin, value] : [value, origin]
  return (
    <div className={cn('flex flex-col', className)}>
      <div className={cn('flex flex-wrap items-baseline justify-between gap-x-3', hideLabel && 'visually-hidden')}>
        <label htmlFor={id} className="text-label font-strong text-text-muted">
          {label}
        </label>
        <span aria-hidden className="text-label text-text">
          <Figures text={valueText} />
        </span>
      </div>
      {children}
      <div className="relative flex h-12 items-center">
        <span aria-hidden className="absolute inset-x-0 h-2 rounded-pill bg-progress-track" />
        <span aria-hidden className={cn('absolute h-2 rounded-pill', disabled ? 'bg-disabled-fg' : 'bg-progress-fill')} style={{ left: origin === min ? 0 : at(from), right: `calc(100% - ${at(to)})` }} />
        {[...new Set(ticks)].map((t) => (
          <span key={t} aria-hidden className={cn('absolute size-1 -translate-x-1/2 rounded-pill', t >= from && t <= to ? 'bg-on-accent' : 'bg-chart-soft')} style={{ left: at(t) }} />
        ))}
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={valueText}
          onChange={(e) => onChange(Number(e.currentTarget.value))}
          onPointerUp={onCommit}
          onKeyUp={onCommit}
          data-testid={testId}
          className={cn(
            'relative m-0 h-12 w-full cursor-pointer touch-pan-y appearance-none rounded-pill bg-transparent disabled:cursor-default',
            '[&::-webkit-slider-runnable-track]:h-12 [&::-webkit-slider-runnable-track]:bg-transparent',
            '[&::-webkit-slider-thumb]:mt-[10px] [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-pill [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-accent [&::-webkit-slider-thumb]:bg-surface [&::-webkit-slider-thumb]:shadow-(--shadow-soft-raised-1)',
            '[&::-webkit-slider-thumb]:transition-shadow [&::-webkit-slider-thumb]:duration-(--duration-1) active:[&::-webkit-slider-thumb]:shadow-[0_0_0_8px_var(--color-accent-muted-pressed)]',
            'disabled:[&::-webkit-slider-thumb]:border-disabled-fg',
          )}
        />
      </div>
    </div>
  )
}
