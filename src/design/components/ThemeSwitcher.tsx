import { useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE } from '../icons'
import { THEMES, useThemeStore, type Theme } from '../theme'
import { Segmented } from './Segmented'
import { THEME_ICONS } from './themeIcons'

export interface ThemeSwitcherProps {
  /** Icon-only 48 x 48 segments (phone app bar), each named "Day theme"…; labels from medium up. */
  iconOnly?: boolean
  /**
   * `vertical`: the navigation-rail variant, three stacked 64 dp wide segments with icon over a
   * caption label, so the rail control is labelled like every other rail item.
   */
  orientation?: 'horizontal' | 'vertical'
  /** Accessible name of the group; defaults to "Theme". */
  label?: string
  fullWidth?: boolean
  className?: string
  /** Called after the theme is applied (the shell persists it to settings here). */
  onChange?: (theme: Theme) => void
}

/**
 * The three-way theme choice Day / Dark / Night (DESIGN.md §7, Night rule 10): one tap reaches any
 * theme, instant cut (no transition), `selectionChanged` haptic. Radio-group semantics; selection is
 * carried by `aria-checked`, the accent-muted fill, a 2 dp inner accent edge and the accent label.
 */
export function ThemeSwitcher({ iconOnly = false, orientation = 'horizontal', label, fullWidth, className, onChange }: ThemeSwitcherProps) {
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
  return <Segmented options={options} value={resolved} onChange={apply} label={groupLabel} iconOnly={iconOnly} fullWidth={fullWidth} className={className} />
}

/** Rail variant: same tokens and grammar as Segmented, stacked, with the label under the icon. */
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
    <div role="radiogroup" aria-label={label} aria-orientation="vertical" onKeyDown={onKeyDown} className={cn('flex w-16 flex-col rounded-segmented border-2 border-border-strong bg-surface', className)}>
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
            tabIndex={index === checkedIndex ? 0 : -1}
            onClick={() => select(index, false)}
            className={cn(
              'flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[calc(var(--radius-segmented)-2px)] px-1 py-1.5 text-center text-caption leading-tight font-strong transition-colors duration-(--duration-1) ease-out',
              checked ? 'bg-accent-muted text-accent-text ring-2 ring-accent ring-inset' : 'text-text-muted hover:bg-state-hover active:bg-state-pressed',
            )}
          >
            <Icon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" />
            <span className="max-w-full break-words">{t(`theme.${theme}`)}</span>
          </button>
        )
      })}
    </div>
  )
}
