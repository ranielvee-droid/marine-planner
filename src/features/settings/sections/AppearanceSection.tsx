import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { type AutosaveStatus, useAutosave } from '@/data/autosave'
import { cn } from '@/design/cn'
import { InlineNotice, Segmented, StatusChip, Toggle } from '@/design/components'
import { Check, ICON_STROKE, Moon, MoonStar, Sun } from '@/design/icons'
import { type Theme, type ThemePreference, useThemeStore } from '@/design/theme'

import { Field, SectionFrame } from '../SectionFrame'

/** The three looks; Auto (follow the phone) is its own switch below, so "Night red" never wraps at 412 dp. */
const THEME_OPTIONS = [
  { value: 'day', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'night', icon: MoonStar },
] as const

const SWATCHES: readonly Theme[] = ['day', 'dark', 'night']

/** Theme (Day / Dark / Night red / Auto) with token-made previews, the Night red note, vibration. */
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
    <SectionFrame id="appearance" title={t('sections.appearance.title')} status={status} onRetry={() => {
        void autosave.retry()
        void hapticsAutosave.retry()
      }}
    >
      <Field label={t('appearance.theme')}>
        <Segmented
          label={t('appearance.theme')}
          options={options}
          value={theme === 'auto' ? ('' as Theme) : theme}
          onChange={(value) => useThemeStore.getState().setTheme(value)}
          fullWidth
        />
      </Field>
      <Toggle
        checked={theme === 'auto'}
        // Off keeps the look on screen now (the phone's choice) as an explicit theme: no flash.
        onChange={(auto) => useThemeStore.getState().setTheme(auto ? 'auto' : resolved)}
        label={t('appearance.themes.auto')}
        description={t('appearance.autoNote')}
      />
      <Field label={t('appearance.preview')}>
        {/* Container query: one column until the panel can hold three swatches without clipping. */}
        <div className="@container">
          <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-3" data-testid="theme-swatches">
            {swatches.map((name) => (
              <Swatch key={name} theme={name} active={name === resolved} />
            ))}
          </div>
        </div>
        {resolved === 'night' ? <p className="text-label font-body text-text-muted">{t('appearance.previewHidden')}</p> : null}
      </Field>
      <InlineNotice kind="info" title={t('appearance.nightTitle')}>
        {t('appearance.nightBody')}
      </InlineNotice>
      <Toggle
        checked={hapticsOn}
        onChange={setHapticsOn}
        label={t('appearance.haptics')}
        description={t('appearance.hapticsDescription')}
      />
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
 * A theme preview drawn with that theme's own tokens: `data-theme` on the swatch re-scopes every
 * CSS custom property, so the swatch shows the real palette whatever the app is painted in.
 */
function Swatch({ theme, active }: { theme: Theme; active: boolean }) {
  const { t } = useTranslation('settings')
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-1.5" data-testid={`swatch-${theme}`}>
      <figcaption className={cn('flex items-center gap-1.5 text-label font-strong', active ? 'text-accent-text' : 'text-text-muted')}>
        {active ? <Check aria-hidden size={16} strokeWidth={ICON_STROKE} /> : null}
        {t(`appearance.themes.${theme}`)}
      </figcaption>
      <div data-theme={theme} aria-hidden className="flex flex-col gap-2 rounded-card border border-border bg-bg px-3 py-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span className="text-label font-strong whitespace-nowrap text-text-muted">{t('appearance.previewTitle')}</span>
          <span className="whitespace-nowrap">
            <span className="numerals text-title font-figure text-numeral-fg">{t('appearance.previewValue')}</span>{' '}
            <span className="text-label font-strong text-text">{t('appearance.previewValueNote')}</span>
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusChip kind="ok" size="sm" label={t('appearance.previewOk')} />
          <StatusChip kind="due" size="sm" label={t('appearance.previewDue')} />
          <StatusChip kind="overdue" size="sm" tone="solid" label={t('appearance.previewOverdue')} />
        </div>
      </div>
    </figure>
  )
}
