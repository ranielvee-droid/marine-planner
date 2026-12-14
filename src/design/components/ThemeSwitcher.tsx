import { useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { useWindowClass } from '@/lib/layout'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE } from '../icons'
import { THEMES, useThemeStore, type Theme } from '../theme'
import { Segmented } from './Segmented'
import { THEME_ICONS } from './themeIcons'

export interface ThemeSwitcherProps {
  /** Icon-only 48 x 48 segments (phone app bar), each named "Day theme"…; labels from medium up. */
  iconOnly?: boolean
  /**
   * `vertical`: the navigation-rail variant, three stacked 56 dp wide segments with icon over a short
   * caption label ("Night", named "Night red"), so the rail control is labelled like every other rail
   * item and no label wraps.
   */
  orientation?: 'horizontal' | 'vertical'
  /** Accessible name of the group; defaults to "Theme". */
  label?: string
  /**
   * `track` (default): the one theme control look, used by the app bar, the rail, onboarding, the lock
   * screen and the kit: an inset track with the chosen theme as a raised key (see Segmented `appearance`).
   * `default`: the form-choice look (1 dp control edge, a Check on the chosen text segment). Prefer
   * `ThemeControl`, which also picks icon-only segments on phones.
   */
  appearance?: 'default' | 'track'
  fullWidth?: boolean
  className?: string
  /** Called after the theme is applied (the shell persists it to settings here). */
  onChange?: (theme: Theme) => void
}

/**
 * The three-way theme choice Day / Dark / Night (DESIGN.md §7, Night rule 10): one tap reaches any
 * theme, instant cut (no transition), `selectionChanged` haptic. Radio-group semantics; selection is
 * carried by `aria-checked` plus the selected look of the chosen appearance (never colour alone).
 */
export function ThemeSwitcher({ iconOnly = false, orientation = 'horizontal', label, appearance = 'track', fullWidth, className, onChange }: ThemeSwitcherProps) {
  const { t } = useTranslation('common')
  const resolved = useThemeStore((state) => state.resolved)
  const setTheme = useThemeStore((state) => state.setTheme)
  const apply = (theme: Theme): void => {
    setTheme(theme)
    onChange?.(theme)
  }
  const groupLabel = label ?? t('theme.groupLabel')

  if (orientation === 'vertical') {
    return <VerticalThemeSwitcher value={resolved} onSelect={apply} label={groupLabel} className={className} />
  }

  const options = THEMES.map((theme) => ({
    value: theme,
    // Icon-only segments are named by aria-label alone: "Day theme", not a bare "Day".
    label: iconOnly ? t(`theme.a11y.${theme}`) : t(`theme.${theme}`),
    icon: THEME_ICONS[theme],
  }))
  return (
    <Segmented
      options={options}
      value={resolved}
      onChange={apply}
      label={groupLabel}
      iconOnly={iconOnly}
      fullWidth={fullWidth}
      appearance={appearance}
      // The theme switch is an instant cut and frequent UI: no check draw, even on tablets.
      animate={false}
      className={className}
    />
  )
}

/**
 * Rail variant: the track look (an inset `surface-inset` track with a 1 dp hairline; the selected segment a
 * raised key with an `accent-text` glyph and label, Night adds the 2 dp `selection-edge`), stacked, label
 * under the icon. The visible label is the short name ("Night"); the accessible name stays the full one ("Night
 * red"), which starts with the visible words (WCAG 2.5.3 label in name).
 */
function VerticalThemeSwitcher({ value, onSelect, label, className }: { value: Theme; onSelect: (theme: Theme) => void; label: string; className?: string }) {
  const { t } = useTranslation('common')
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const checkedIndex = Math.max(0, THEMES.indexOf(value))
  const select = (index: number, focus: boolean): void => {
    const theme = THEMES[index]
    if (!theme) return
    if (theme !== value) {
      void haptics.selection()
      onSelect(theme)
    }
    if (focus) refs.current[index]?.focus()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const last = THEMES.length - 1
    let next: number | null = null
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = checkedIndex >= last ? 0 : checkedIndex + 1
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = checkedIndex <= 0 ? last : checkedIndex - 1
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = last
    if (next === null) return
    event.preventDefault()
    // The rail's own arrow-key handler must not also move focus.
    event.stopPropagation()
    select(next, true)
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-orientation="vertical"
      data-appearance="track"
      onKeyDown={onKeyDown}
      className={cn('flex w-16 flex-col gap-0.5 rounded-segmented border border-border bg-surface-inset p-0.5 shadow-(--shadow-soft-inset) night:bg-bg-sunken', className)}
    >
      {THEMES.map((theme, index) => {
        const checked = theme === value
        const Icon = THEME_ICONS[theme]
        return (
          <button
            key={theme}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={t(`theme.${theme}`)}
            tabIndex={index === checkedIndex ? 0 : -1}
            onClick={() => select(index, false)}
            className={cn(
              'flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[calc(var(--radius-segmented)-3px)] border px-1 py-1.5 text-center text-caption leading-tight font-strong whitespace-nowrap transition-colors duration-(--duration-1) ease-out',
              checked
                ? 'border-edge bg-surface-raised text-accent-text shadow-(--shadow-soft-raised-1) night:border-transparent night:ring-2 night:ring-selection-edge night:ring-inset'
                : 'border-transparent text-text-muted hover:bg-state-hover active:bg-state-pressed',
            )}
          >
            <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
            <span>{t(`theme.short.${theme}`)}</span>
          </button>
        )
      })}
    </div>
  )
}

export interface ThemeControlProps {
  /** `bar` (default): the horizontal track, icon-only on phones (labels from medium up). `rail`: stacked. */
  placement?: 'bar' | 'rail'
  /** Accessible name of the group; defaults to "Theme". */
  label?: string
  className?: string
  /** Called after the theme is applied. */
  onChange?: (theme: Theme) => void
}

/**
 * The one theme control (DESIGN.md Top app bar, Night rule 10): the same component in the app bar, the
 * rail, the onboarding and lock headers and the kit gallery. An inset track with the chosen theme as a
 * raised key; icon-only 48 x 48 segments on phones, icon + word from medium up, stacked in the rail.
 */
export function ThemeControl({ placement = 'bar', label, className, onChange }: ThemeControlProps) {
  const compact = useWindowClass() === 'compact'
  if (placement === 'rail') return <ThemeSwitcher orientation="vertical" label={label} className={className} onChange={onChange} />
  return <ThemeSwitcher iconOnly={compact} appearance="track" label={label} className={className} onChange={onChange} />
}
