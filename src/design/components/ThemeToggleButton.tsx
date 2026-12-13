import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'

import { stepTheme, useThemeStore } from '../theme'
import { IconButton, type IconButtonProps } from './IconButton'
import { THEME_ICONS } from './themeIcons'

export type ThemeToggleButtonProps = Omit<IconButtonProps, 'icon' | 'label' | 'onClick'>

/**
 * Single-button theme step day -> dark -> night -> dark (Night never steps to Day, DESIGN.md Night
 * rule 10). The icon and the label both name the target theme. The shell does not use it: the app
 * bar, the rail and onboarding carry the three-way ThemeSwitcher. Kept for the kit gallery.
 */
export function ThemeToggleButton(props: ThemeToggleButtonProps) {
  const { t } = useTranslation('common')
  const resolved = useThemeStore((state) => state.resolved)
  const setTheme = useThemeStore((state) => state.setTheme)
  const next = stepTheme(resolved)
  return (
    <IconButton
      {...props}
      icon={THEME_ICONS[next]}
      label={t('theme.themeToggleLabel', { next: t(`theme.${next}`) })}
      onClick={() => {
        void haptics.selection()
        setTheme(next)
      }}
    />
  )
}
