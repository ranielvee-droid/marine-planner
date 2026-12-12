import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'

import type { Database } from '@/data/db/Database'
import type { Settings } from '@/domain/settings'
import { i18n } from '@/i18n'

import type { Repos } from '../repos'
import { DbProvider } from './DbProvider'
import { SettingsProvider } from './SettingsProvider'

export interface AppProvidersProps {
  db: Database
  settings: Settings
  repos?: Repos
  children: ReactNode
}

/** i18next + database + settings, in that order. The toast viewport is mounted by the root layout. */
export function AppProviders({ db, settings, repos, children }: AppProvidersProps) {
  return (
    <I18nextProvider i18n={i18n}>
      <DbProvider db={db} repos={repos}>
        <SettingsProvider initial={settings}>{children}</SettingsProvider>
      </DbProvider>
    </I18nextProvider>
  )
}
