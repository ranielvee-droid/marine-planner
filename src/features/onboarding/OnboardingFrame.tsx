import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '@/app/AppMark'
import { ThemeToggleButton } from '@/design/components'

/**
 * Full-page frame for onboarding (it renders outside the tab shell): its own compact top bar with
 * the app mark, the title, an optional autosave status and the one-tap theme control.
 */
export function OnboardingFrame({ autosave, children }: { autosave?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation('onboarding')
  return (
    <div data-testid="onboarding" className="flex h-dvh flex-col bg-bg px-safe">
      <header className="shrink-0 border-b border-border bg-bg pt-safe">
        <div className="flex min-h-16 items-center gap-3 pr-2 pl-4 medium:pl-6">
          <AppMark size={32} />
          <h1 className="min-w-0 flex-1 truncate text-title font-strong text-text medium:text-headline">{t('title')}</h1>
          {autosave ? <div className="flex shrink-0 items-center">{autosave}</div> : null}
          <ThemeToggleButton size="lg" />
        </div>
      </header>
      {children}
    </div>
  )
}
