import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AppMark } from '@/app/AppMark'
import { HeroArt, HeroWaves } from '@/design/components'
import { cn } from '@/design/cn'

/**
 * Full-page frame for onboarding (it renders outside the tab shell): its own compact top bar with
 * the app mark, the title and an optional autosave status. `hero` (the phone's welcome screen): the whole
 * page is the blue surface.
 */
export function OnboardingFrame({ autosave, hero = false, children }: { autosave?: ReactNode; hero?: boolean; children: ReactNode }) {
  const { t } = useTranslation('onboarding')
  return (
    <div data-testid="onboarding" className={cn('relative isolate flex h-dvh flex-col overflow-hidden px-safe', hero ? 'surface-hero' : 'bg-bg')}>
      {hero ? <WelcomeArt /> : null}
      <header className="shrink-0 pt-safe">
        <div className="flex min-h-16 items-center gap-3 pr-2 pl-4 medium:pl-6">
          <AppMark size={36} inverse={hero} />
          <h1 className="min-w-0 flex-1 truncate text-title font-strong text-text">{t('title')}</h1>
          {autosave ? <div className="flex shrink-0 items-center">{autosave}</div> : null}
        </div>
      </header>
      {children}
    </div>
  )
}

/** The line art of the blue welcome surface: a large compass top right, swells at the foot. */
export function WelcomeArt() {
  return (
    <>
      <HeroArt className="-top-24 -right-28 -z-10 size-96 medium:-top-28 medium:-right-24 medium:size-120" />
      <HeroWaves className="inset-x-0 bottom-20 -z-10 h-20 w-full medium:bottom-6" />
    </>
  )
}
