import { useTranslation } from 'react-i18next'

import { EmptyState, ThemeToggleButton } from '@/design/components'
import { Anchor } from '@/design/icons'

import { AppMark } from '../AppMark'

/** Full-page stand-in for the onboarding flow (replaced by the onboarding module). */
export function OnboardingPlaceholder() {
  const { t } = useTranslation()
  return (
    <div data-testid="onboarding-placeholder" className="flex min-h-dvh flex-col bg-bg pt-safe pb-safe px-safe">
      <header className="flex min-h-16 items-center gap-3 px-4">
        <AppMark size={32} />
        <h1 className="min-w-0 flex-1 text-title font-strong text-text">{t('shell:titles.onboarding')}</h1>
        <ThemeToggleButton size="lg" />
      </header>
      <main className="flex flex-1 items-center justify-center px-4">
        <EmptyState icon={Anchor} title={t('shell:placeholder.title')} body={t('shell:placeholder.body', { area: t('shell:titles.onboarding') })} />
      </main>
    </div>
  )
}
