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
 * The switch track and thumb (shared by Toggle and SettingRow). Track 52 x 32, 2 dp frame; the 20 dp
 * thumb moves by translate (compositor-only), and On is told by position AND a Check glyph, never by
 * brightness alone (Night has only one hue).
 */
export function SwitchTrack({ checked, disabled = false }: { checked: boolean; disabled?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative inline-flex h-8 w-13 shrink-0 items-center rounded-pill border-2 transition-colors duration-(--duration-1)',
        disabled
          ? 'border-border bg-disabled-bg'
          : checked
            ? 'border-accent bg-accent night:bg-accent-muted'
            : 'border-border-strong bg-bg-sunken',
      )}
    >
      <span
        className={cn(
          // Track inner width 48 (52 - 2 x 2 border): the 20 dp thumb sits 4 in, so on = 20 dp further right.
          'absolute top-1/2 left-1 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-pill transition-[translate,background-color] duration-(--duration-1) ease-out',
          checked ? 'translate-x-5' : 'translate-x-0',
          disabled ? 'bg-disabled-fg text-disabled-bg' : checked ? 'bg-on-accent text-accent night:bg-accent night:text-on-accent' : 'bg-border-strong',
        )}
      >
        {checked ? <Check data-testid="toggle-on-glyph" size={14} strokeWidth={3} /> : null}
      </span>
    </span>
  )
}
