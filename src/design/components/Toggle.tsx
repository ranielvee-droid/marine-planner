import { forwardRef, useId, type KeyboardEvent, type ReactNode } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { Check } from '../icons'

export interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
  className?: string
  id?: string
}

/**
 * Switch row: the whole >= 56 dp row is the target (role=switch). Space and Enter toggle.
 * The thumb is a small accent shape (Night: a bright red thumb on a framed track).
 */
export const Toggle = forwardRef<HTMLDivElement, ToggleProps>(function Toggle({ checked, onChange, label, description, disabled = false, className, id }, ref) {
  const autoId = useId()
  const baseId = id ?? `tg-${autoId}`
  const flip = (): void => {
    if (disabled) return
    void haptics.selection()
    onChange(!checked)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      flip()
    }
  }
  return (
    <div
      ref={ref}
      id={baseId}
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      aria-labelledby={`${baseId}-label`}
      aria-describedby={description ? `${baseId}-desc` : undefined}
      tabIndex={disabled ? -1 : 0}
      onClick={flip}
      onKeyDown={onKeyDown}
      className={cn(
        'flex min-h-14 w-full items-center gap-4 rounded-button px-3 py-2 transition-colors duration-(--duration-1) ease-out select-none',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-state-hover active:bg-state-pressed',
        className,
      )}
    >
      <span className="min-w-0 flex-1">
        <span id={`${baseId}-label`} className={cn('block text-body-lg', disabled ? 'text-disabled-fg' : 'text-text')}>
          {label}
        </span>
        {description ? (
          <span id={`${baseId}-desc`} className={cn('block text-label', disabled ? 'text-disabled-fg' : 'text-text-muted')}>
            {description}
          </span>
        ) : null}
      </span>
      <SwitchTrack checked={checked} disabled={disabled} />
    </div>
  )
})

/**
 * The switch track and thumb (shared by Toggle and SettingRow). Track 52 x 32: an inset well (`surface-inset`
 * + inset shadow + 1 dp `edge`); the 20 dp knob is a raised key (`surface-raised` + 1 dp edge + raised-1).
 * Checked: a pale teal track (`accent-muted`, 1 dp `accent` edge) with a solid `accent` knob carrying a
 * tinted `on-accent` Check, so the primary button stays the only large solid teal fill (E3). The knob moves by
 * translate (compositor-only), and On is told by position AND the Check glyph, never by brightness alone
 * (Night has only one hue). Night keeps its 2 dp frame, the `border-strong` knob and the red checked knob.
 */
export function SwitchTrack({ checked, disabled = false }: { checked: boolean; disabled?: boolean }) {
  return (
    <span
      aria-hidden
      data-checked={checked || undefined}
      className={cn(
        'relative inline-flex h-8 w-13 shrink-0 items-center rounded-pill border transition-colors duration-(--duration-1) night:border-2',
        disabled
          ? 'border-border bg-disabled-bg'
          : checked
            ? 'border-accent bg-accent-muted shadow-(--shadow-soft-inset)'
            : 'border-edge bg-surface-inset shadow-(--shadow-soft-inset) night:border-border-strong night:bg-bg-sunken',
      )}
    >
      <span
        className={cn(
          // Day/Dark: inner width 50 (52 - 2 x 1): the 20 dp knob sits 5 in, on = 20 dp further right, 5 from the
          // far edge. Night: inner 48 (2 dp frame), 4 in.
          'absolute top-1/2 left-[5px] inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-pill transition-[translate,background-color] duration-(--duration-1) ease-out night:left-1',
          checked ? 'translate-x-5' : 'translate-x-0',
          disabled
            ? 'bg-disabled-fg text-disabled-bg'
            : checked
              ? 'bg-accent text-on-accent shadow-(--shadow-soft-raised-1)'
              : 'border border-edge bg-surface-raised shadow-(--shadow-soft-raised-1) night:border-0 night:bg-border-strong',
        )}
      >
        {checked ? <Check data-testid="toggle-on-glyph" size={14} strokeWidth={3} /> : null}
      </span>
    </span>
  )
}
