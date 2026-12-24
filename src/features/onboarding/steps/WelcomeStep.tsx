import { Trans, useTranslation } from 'react-i18next'

import { CloudOff, HardDrive, ICON_SIZES, ICON_STROKE, Smartphone, type LucideIcon } from '@/design/icons'

import type { StepProps } from '../stepProps'

const FACTS: readonly { id: 'offline' | 'device' | 'backups'; icon: LucideIcon }[] = [
  { id: 'offline', icon: CloudOff },
  { id: 'device', icon: Smartphone },
  { id: 'backups', icon: HardDrive },
]

/** The first screen, on the blue surface: a large headline with the app's name on a white plate, then three facts. */
export function WelcomeStep({ headingId }: Pick<StepProps, 'headingId'>) {
  const { t } = useTranslation('onboarding')
  return (
    <div className="flex flex-col gap-8 pt-16 medium:pt-24">
      <header className="flex flex-col gap-4">
        <h2 id={headingId} tabIndex={-1} className="text-[2.5rem] leading-[1.22] font-strong tracking-tight text-text outline-none medium:text-[3.25rem]">
          <Trans t={t} i18nKey="welcome.title" components={{ name: <span className="-mx-1 box-decoration-clone rounded-[12px] bg-surface px-3 text-accent" /> }} />
        </h2>
        <p className="max-w-[52ch] text-body-lg text-text-muted">{t('welcome.body')}</p>
      </header>
      <ul aria-label={t('welcome.factsLabel')} className="m-0 flex list-none flex-col gap-4 p-0">
        {FACTS.map(({ id, icon: Icon }) => (
          <li key={id} className="flex items-start gap-4">
            <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-tile bg-hero-chip">
              <Icon size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-body-lg font-strong text-text">{t(`welcome.facts.${id}.title`)}</span>
              <span className="max-w-[52ch] text-body text-text-muted">{t(`welcome.facts.${id}.body`)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
