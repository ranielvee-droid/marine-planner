import { useTranslation } from 'react-i18next'

import { THEMES, useThemeStore, type Theme } from '../theme'
import { Segmented } from './Segmented'
import { THEME_ICONS } from './themeIcons'

export interface ThemeSwitcherProps {
  /** Icon-only 48 x 48 segments (phone app bar); labels from medium up. */
  iconOnly?: boolean
  /** Accessible name of the group (pass t('settings…') or similar); defaults to the three theme names. */
  label?: string
  fullWidth?: boolean
  className?: string
  /** Called after the theme is applied (the shell persists it to settings here). */
  onChange?: (theme: Theme) => void
}

/** The three-way theme choice Day / Dark / Night (DESIGN.md §7): instant cut, no transition. */
export function ThemeSwitcher({ iconOnly = false, label, fullWidth, className, onChange }: ThemeSwitcherProps) {
  const { t } = useTranslation('common')
  const resolved = useThemeStore((state) => state.resolved)
  const setTheme = useThemeStore((state) => state.setTheme)
  const options = THEMES.map((theme) => ({ value: theme, label: t(`theme.${theme}`), icon: THEME_ICONS[theme] }))
  return (
    <Segmented
      options={options}
      value={resolved}
      onChange={(theme) => {
        setTheme(theme)
        onChange?.(theme)
      }}
      label={label ?? options.map((option) => option.label).join(' / ')}
      iconOnly={iconOnly}
      fullWidth={fullWidth}
      className={className}
    />
  )
}
