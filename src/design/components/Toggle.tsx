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
 * Switch row: the whole >= 56 dp row is the target (role=switch). Space and Enter toggle. The row reaches
 * 12 dp past its column on both sides, so its label lines up with the fields around it.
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
        '-mx-3 flex min-h-14 w-[calc(100%+var(--spacing)*6)] items-center gap-4 rounded-button px-3 py-2 transition-colors duration-(--duration-1) ease-out select-none',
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
 * The switch track and thumb (shared by Toggle and SettingRow). Track 52 x 32 with a 1 dp `edge`; checked, a
 * solid blue track with a white 24 dp knob carrying a Check. The knob moves by translate (compositor-only),
 * and On is told by position and the Check glyph, never by colour alone.
 */
export function SwitchTrack({ checked, disabled = false }: { checked: boolean; disabled?: boolean }) {
  return (
    <span
      aria-hidden
      data-checked={checked || undefined}
      className={cn(
        'relative inline-flex h-8 w-13 shrink-0 items-center rounded-pill border transition-colors duration-(--duration-1)',
        disabled
          ? 'border-border bg-disabled-bg'
          : checked
            ? 'border-accent bg-accent'
            : 'border-edge bg-surface-inset',
      )}
    >
      <span
        className={cn(
          // Inner width 50 (52 - 2 x 1): the 24 dp knob sits 3 in, on = 20 dp further right, 3 from the far edge.
          'absolute top-1/2 left-[3px] inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-pill transition-[translate,background-color] duration-(--duration-1) ease-out',
          checked ? 'translate-x-5' : 'translate-x-0',
          disabled
            ? 'bg-disabled-fg text-disabled-bg'
            : checked
              ? 'bg-surface text-accent'
              : 'bg-edge',
        )}
      >
        {checked ? <Check data-testid="toggle-on-glyph" size={14} strokeWidth={3} /> : null}
      </span>
    </span>
  )
}
