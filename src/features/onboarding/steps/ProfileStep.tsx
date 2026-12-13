import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { reportError } from '@/data/platform/errorReporting'
import { Segmented, TextField } from '@/design/components'
import { LANGUAGES, type Language } from '@/domain/types'

import { RANK_SUGGESTIONS } from '../model'
import { StepHeader, SuggestionPills } from '../parts'
import { FIELD_ATTR } from '../stepProps'
import type { StepProps } from '../stepProps'

export function ProfileStep({ draft, update, errorFor, touch, headingId }: StepProps) {
  const { t } = useTranslation('onboarding')
  const { setSetting } = useSettings()
  const [languageError, setLanguageError] = useState(false)
  const profile = draft.profile
  const set = (patch: Partial<typeof profile>): void => update((d) => ({ ...d, profile: { ...d.profile, ...patch } }))

  const changeLanguage = async (language: Language): Promise<void> => {
    set({ language })
    try {
      // Persists the setting and switches i18next live (SettingsProvider side effect).
      await setSetting('language', language)
      setLanguageError(false)
    } catch (err) {
      reportError(err, { source: 'onboarding.language' })
      setLanguageError(true)
    }
  }

  const rankOptions = RANK_SUGGESTIONS.map((key) => ({ value: t(`profile.ranks.${key}`), label: t(`profile.ranks.${key}`) }))

  return (
    <div className="flex flex-col gap-6">
      <StepHeader id={headingId} title={t('profile.title')} intro={t('profile.intro')} />
      <TextField
        {...FIELD_ATTR}
        label={t('profile.fullName')}
        hint={t('profile.fullNameHint')}
        value={profile.fullName}
        onChange={(e) => set({ fullName: e.target.value })}
        onBlur={() => touch('fullName')}
        error={errorFor('fullName')}
        autoComplete="name"
        autoCapitalize="words"
        enterKeyHint="next"
        maxLength={200}
      />
      <div className="flex flex-col gap-3">
        <TextField
          {...FIELD_ATTR}
          label={t('profile.rank')}
          hint={t('profile.rankHint')}
          placeholder={t('profile.rankPlaceholder')}
          value={profile.rank}
          onChange={(e) => set({ rank: e.target.value })}
          onBlur={() => touch('rank')}
          error={errorFor('rank')}
          autoCapitalize="words"
          enterKeyHint="next"
          maxLength={100}
        />
        <SuggestionPills label={t('profile.rankSuggestions')} options={rankOptions} value={profile.rank.trim()} onPick={(rank) => set({ rank })} />
      </div>
      <div className="flex flex-col gap-2">
        <span id={`${headingId}-lang`} className="text-label font-strong text-text-muted">
          {t('profile.language')}
        </span>
        <Segmented
          label={t('profile.language')}
          value={profile.language}
          onChange={(value) => void changeLanguage(value)}
          options={LANGUAGES.map((code) => ({ value: code, label: t(`common:language.${code}`) }))}
        />
        <p className={languageError ? 'text-label font-strong text-status-overdue-fg' : 'text-label text-text-muted'} role={languageError ? 'alert' : undefined}>
          {languageError ? t('profile.languageError') : t('profile.languageHint')}
        </p>
      </div>
    </div>
  )
}
