import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'

import { nextTheme, useThemeStore } from '../theme'
import { IconButton, type IconButtonProps } from './IconButton'
import { THEME_ICONS } from './themeIcons'

export type ThemeToggleButtonProps = Omit<IconButtonProps, 'icon' | 'label' | 'onClick'>

/**
 * One-tap cycle day -> dark -> night -> day. The icon shows the current theme; the label names the next.
 * (DESIGN.md prefers the three-way ThemeSwitcher in the app bar; this is the compact alternative.)
 */
export function ThemeToggleButton(props: ThemeToggleButtonProps) {
  const { t } = useTranslation('common')
  const resolved = useThemeStore((state) => state.resolved)
  const cycle = useThemeStore((state) => state.cycle)
  const next = nextTheme(resolved)
  return (
    <IconButton
      {...props}
      icon={THEME_ICONS[resolved]}
      label={t('theme.themeToggleLabel', { next: t(`theme.${next}`) })}
      onClick={() => {
        void haptics.selection()
        cycle()
      }}
    />
  )
}
