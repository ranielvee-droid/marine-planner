import { useId, type KeyboardEvent, type ReactNode } from 'react'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { ChevronRight, ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'
import { transition } from './styles'
import { SwitchTrack } from './Toggle'

export interface SettingRowToggle {
  checked: boolean
  onChange: (checked: boolean) => void
}

export interface SettingRowProps {
  /** Leading glyph, 24 in `text-muted` (bare, never in a tinted disc). */
  icon?: LucideIcon
  title: ReactNode
  /** Supporting line under the title (what the setting does, or its consequence). */
  description?: ReactNode
  /**
   * A switch: the whole row is the target (`role="switch"`), the track sits trailing. Space and Enter
   * toggle, with the `selectionChanged` haptic.
   */
  toggle?: SettingRowToggle
  /** Current value shown trailing in `text-muted` ("24 h", "English", "5 min"). With `onSelect`, before the chevron. */
  value?: ReactNode
  /** Any other trailing control (a Tag such as "No PIN set", a small Button). Not with `toggle` or `onSelect`. */
  control?: ReactNode
  /** The whole row opens a sub-screen or a picker sheet: `role="button"`, trailing ChevronRight 24. */
  onSelect?: () => void
  disabled?: boolean
  className?: string
  'data-testid'?: string
}

/**
 * One settings line (ListItem anatomy, min 72 dp): optional leading icon, title in `body-lg`, a
 * supporting line, and one trailing thing: a switch, a value + chevron, or a control. Put rows in a
 * `<Card padding="none">`: rows divide themselves with a 1 dp `divider`, pad 16 / 20 like the card,
 * and round their pressed fill to the card's corners at the ends. Never nest a Card inside.
 */
export function SettingRow({ icon: Icon, title, description, toggle, value, control, onSelect, disabled = false, className, 'data-testid': testId }: SettingRowProps) {
  const id = useId()
  const titleId = `${id}-title`
  const descId = `${id}-desc`
  const mode = toggle ? 'switch' : onSelect ? 'button' : 'static'
  const activate = (): void => {
    if (disabled) return
    if (toggle) {
      void haptics.selection()
      toggle.onChange(!toggle.checked)
    } else onSelect?.()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (mode === 'static') return
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      activate()
    }
  }
  const interactive = mode !== 'static' && !disabled
  return (
    <div
      data-testid={testId}
      data-setting-row=""
      role={mode === 'static' ? undefined : mode}
      aria-checked={toggle ? toggle.checked : undefined}
      aria-disabled={mode !== 'static' && disabled ? true : undefined}
      aria-labelledby={mode === 'static' ? undefined : titleId}
      aria-describedby={mode !== 'static' && description ? descId : undefined}
      tabIndex={mode === 'static' ? undefined : disabled ? -1 : 0}
      onClick={mode === 'static' ? undefined : activate}
      onKeyDown={onKeyDown}
      className={cn(
        'flex min-h-18 w-full items-center gap-4 border-divider px-4 py-3 text-left select-none not-first:border-t first:rounded-t-card last:rounded-b-card medium:px-5',
        interactive && cn('cursor-pointer', transition, 'hover:bg-state-hover active:bg-state-pressed'),
        mode !== 'static' && disabled && 'cursor-not-allowed',
        className,
      )}
    >
      {Icon ? <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className={cn('shrink-0', disabled ? 'text-disabled-fg' : 'text-text-muted')} /> : null}
      <span className="min-w-0 flex-1">
        <span id={titleId} className={cn('block text-body-lg break-words', disabled ? 'text-disabled-fg' : 'text-text')}>
          {title}
        </span>
        {description ? (
          <span id={descId} className={cn('mt-0.5 block text-label font-body', disabled ? 'text-disabled-fg' : 'text-text-muted')}>
            {description}
          </span>
        ) : null}
      </span>
      {toggle ? (
        <SwitchTrack checked={toggle.checked} disabled={disabled} />
      ) : (
        <>
          {value != null && value !== '' ? <span className={cn('max-w-[45%] shrink-0 text-right text-body break-words', disabled ? 'text-disabled-fg' : 'text-text-muted')}>{value}</span> : null}
          {control && !onSelect ? <span className="flex shrink-0 items-center gap-2">{control}</span> : null}
          {onSelect ? <ChevronRight aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-faint" /> : null}
        </>
      )}
    </div>
  )
}
