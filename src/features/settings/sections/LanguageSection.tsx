import { useTranslation } from 'react-i18next'

import { InlineNotice, ListGroup, ListItem } from '@/design/components'
import { Languages } from '@/design/icons'
import { SUPPORTED_LANGUAGES } from '@/i18n'

import { SectionFrame } from '../SectionFrame'
import { useSettingAutosave } from '../useSettingAutosave'

/** English / Filipino. Switching is live: `setSetting('language')` also calls `changeLanguage`. */
export function LanguageSection({ delay = 0 }: { delay?: number }) {
  const { t } = useTranslation('settings')
  const { value, setValue, autosave } = useSettingAutosave('language', delay)
  return (
    <SectionFrame id="language" title={t('sections.language.title')} status={autosave.status} onRetry={() => void autosave.retry()}>
      <ListGroup label={t('language.label')} data-testid="language-list">
        {SUPPORTED_LANGUAGES.map(({ code }) => (
          <ListItem
            key={code}
            leadingIcon={Languages}
            // Each language is named in itself so it can be found whatever the current language is.
            title={t(`language.${code}`, { lng: code })}
            supporting={code === 'fil' ? t('language.filNote') : undefined}
            selected={value === code}
            onSelect={() => setValue(code)}
            lang={code}
          />
        ))}
      </ListGroup>
      {value === 'fil' ? <InlineNotice kind="info">{t('language.filNote')}</InlineNotice> : null}
    </SectionFrame>
  )
}
