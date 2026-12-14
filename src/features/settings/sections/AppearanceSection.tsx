import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { type AutosaveStatus, useAutosave } from '@/data/autosave'
import { cn } from '@/design/cn'
import { Card, InlineNotice, Segmented, SettingRow, StatusDot } from '@/design/components'
import { Check, ICON_STROKE, Moon, MoonStar, Sun } from '@/design/icons'
import { type Theme, type ThemePreference, useThemeStore } from '@/design/theme'

import { ControlRow, SectionFrame, SettingsGroup } from '../SectionFrame'

/** The three looks; Auto (follow the phone) is its own switch below, so "Night red" never wraps at 412 dp. */
const THEME_OPTIONS = [
  { value: 'day', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'night', icon: MoonStar },
] as const

const SWATCHES: readonly Theme[] = ['day', 'dark', 'night']

/**
 * Theme (Day / Dark / Night red, then Auto) in one block, the token-made mini previews with the Night
 * red note flat beside them, then vibration in its own block.
 */
export function AppearanceSection({ delay = 0 }: { delay?: number }) {
  const { t } = useTranslation('settings')
  const { settings, setSetting } = useSettings()
  const theme = useThemeStore((s) => s.theme)
  const resolved = useThemeStore((s) => s.resolved)
  const [hapticsOn, setHapticsOn] = useState(settings.haptics)
  const saveHaptics = useCallback(
    async (value: boolean) => {
      await setSetting('haptics', value)
    },
    [setSetting],
  )
  const hapticsAutosave = useAutosave({ value: hapticsOn, save: saveHaptics, delay })

  const save = useCallback(
    async (value: ThemePreference) => {
      await setSetting('theme', value)
    },
    [setSetting],
  )
  const autosave = useAutosave({ value: theme, save, delay })
  const status = combineStatus(autosave.status, hapticsAutosave.status)

  const options = THEME_OPTIONS.map((o) => ({ value: o.value, icon: o.icon, label: t(`appearance.themes.${o.value}`) }))
  // In Night red only the Night preview is drawn: a Day swatch would light up a dark bridge.
  const swatches = resolved === 'night' ? (['night'] as const) : SWATCHES

  return (
    <SectionFrame
      id="appearance"
      title={t('sections.appearance.title')}
      status={status}
      onRetry={() => {
        void autosave.retry()
        void hapticsAutosave.retry()
      }}
    >
      <SettingsGroup label={t('appearance.theme')} testId="appearance-theme">
        <ControlRow title={t('appearance.theme')} description={t('appearance.themeDescription')}>
          {/* On phones the track takes 8 dp of the row's side padding, so "Night red" keeps one line at 412 dp. */}
          <div className="-mx-2 medium:mx-0">
            <Segmented
              label={t('appearance.theme')}
              options={options}
              value={theme === 'auto' ? ('' as Theme) : theme}
              onChange={(value) => useThemeStore.getState().setTheme(value)}
              fullWidth
            />
          </div>
        </ControlRow>
        <SettingRow
          title={t('appearance.themes.auto')}
          description={t('appearance.autoNote')}
          // Off keeps the look on screen now (the phone's choice) as an explicit theme: no flash.
          toggle={{ checked: theme === 'auto', onChange: (auto) => useThemeStore.getState().setTheme(auto ? 'auto' : resolved) }}
          data-testid="appearance-auto"
        />
      </SettingsGroup>
      <section aria-labelledby="appearance-preview-title" className="flex flex-col gap-2">
        <h3 id="appearance-preview-title" className="px-1 text-label font-strong text-text-muted">
          {t('appearance.preview')}
        </h3>
        {/* One row of three mini previews at every width (each one is drawn in its own theme's tokens). */}
        <div className="grid max-w-xl grid-cols-3 gap-2 medium:gap-3" data-testid="theme-swatches">
          {swatches.map((name) => (
            <Swatch key={name} theme={name} active={name === resolved} />
          ))}
        </div>
        {resolved === 'night' ? <p className="px-1 text-label font-body text-text-muted">{t('appearance.previewHidden')}</p> : null}
        {/* Guidance sits flat on the background (soft-surface §5b). */}
        <InlineNotice kind="info" title={t('appearance.nightTitle')} className="mt-2">
          {t('appearance.nightBody')}
        </InlineNotice>
      </section>
      <SettingsGroup label={t('appearance.haptics')} testId="appearance-feedback">
        <SettingRow
          title={t('appearance.haptics')}
          description={t('appearance.hapticsDescription')}
          toggle={{ checked: hapticsOn, onChange: setHapticsOn }}
          data-testid="appearance-haptics"
        />
      </SettingsGroup>
    </SectionFrame>
  )
}

/** One indicator for two autosaved fields: an error wins, then saving, then saved. */
function combineStatus(a: AutosaveStatus, b: AutosaveStatus): AutosaveStatus {
  for (const s of ['error', 'saving', 'saved'] as const) {
    if (a === s || b === s) return s
  }
  return 'idle'
}

/**
 * A mini theme preview drawn with that theme's own tokens: `data-theme` on the tile re-scopes every
 * CSS custom property (shadows included), so the tile shows the actual look whatever the app is
 * painted in. Day and Dark: a lit raised face on the soft panel; Night red: the same face, flat (its
 * shadow token is empty), red on black. About 96 dp tall with its caption.
 */
function Swatch({ theme, active }: { theme: Theme; active: boolean }) {
  const { t } = useTranslation('settings')
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-1.5" data-testid={`swatch-${theme}`}>
      <figcaption className={cn('flex min-h-5 items-center gap-1 text-label font-strong', active ? 'text-accent-text' : 'text-text-muted')}>
        {active ? <Check aria-hidden size={16} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
        <span className="truncate">{t(`appearance.themes.${theme}`)}</span>
      </figcaption>
      <div data-theme={theme} aria-hidden className={cn('rounded-card border bg-bg p-2', active ? 'border-2 border-accent' : 'border-border')}>
        <Card padding="none" className="flex flex-col gap-1.5 px-2.5 py-2" data-swatch-face="">
          <span className="numerals text-title leading-none font-figure text-numeral-fg">{t('appearance.previewValue')}</span>
          <span className="flex items-center gap-1.5">
            <StatusDot kind="ok" label={t('appearance.previewOk')} />
            <StatusDot kind="due" label={t('appearance.previewDue')} />
            <StatusDot kind="overdue" label={t('appearance.previewOverdue')} />
          </span>
        </Card>
      </div>
    </figure>
  )
}
