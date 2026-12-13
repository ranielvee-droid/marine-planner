import { useTranslation } from 'react-i18next'

import { AppMark } from '@/app/AppMark'
import { CloudOff, HardDrive, Smartphone } from '@/design/icons'

import { FactRow } from '../parts'
import type { StepProps } from '../stepProps'

export function WelcomeStep({ headingId }: Pick<StepProps, 'headingId'>) {
  const { t } = useTranslation('onboarding')
  return (
    <div className="flex flex-col gap-6">
      <AppMark size={64} />
      <header className="flex flex-col gap-3">
        <h2 id={headingId} tabIndex={-1} className="text-display font-strong text-balance text-text outline-none">
          {t('welcome.title')}
        </h2>
        <p className="max-w-[68ch] text-body-lg text-text-muted">{t('welcome.body')}</p>
      </header>
      <ul aria-label={t('welcome.factsLabel')} className="m-0 flex list-none flex-col p-0">
        <FactRow icon={CloudOff} title={t('welcome.facts.offline.title')} body={t('welcome.facts.offline.body')} />
        <FactRow icon={Smartphone} title={t('welcome.facts.device.title')} body={t('welcome.facts.device.body')} />
        <FactRow icon={HardDrive} title={t('welcome.facts.backups.title')} body={t('welcome.facts.backups.body')} />
      </ul>
    </div>
  )
}
