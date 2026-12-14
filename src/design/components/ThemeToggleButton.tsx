import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'

import { stepTheme, useThemeStore } from '../theme'
import { IconButton, type IconButtonProps } from './IconButton'
import { THEME_ICONS } from './themeIcons'

export type ThemeToggleButtonProps = Omit<IconButtonProps, 'icon' | 'label' | 'onClick'>

/**
 * Single-button theme step day -> dark -> night -> dark (Night never steps to Day, DESIGN.md Night
 * rule 10). The icon and the label both name the target theme.
 *
 * @deprecated One theme control everywhere (polish review #3): use `ThemeControl`. Kept only so old
 * imports compile; nothing in the app renders it.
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
