import { useTranslation } from 'react-i18next'

import { Card, InlineNotice, SettingRow } from '@/design/components'
import { FileText, LifeBuoy, ListChecks } from '@/design/icons'

import { FactRow, StepHeader } from '../parts'
import type { StepProps } from '../stepProps'

export function TemplatesStep({ draft, update, headingId }: StepProps) {
  const { t } = useTranslation('onboarding')
  return (
    <div className="flex flex-col gap-6">
      <StepHeader id={headingId} title={t('templates.title')} intro={t('templates.intro')} />
      <ul className="m-0 flex list-none flex-col p-0">
        <FactRow icon={FileText} title={t('templates.items.certificates')} />
        <FactRow icon={LifeBuoy} title={t('templates.items.lsa')} />
        <FactRow icon={ListChecks} title={t('templates.items.tasks')} />
      </ul>
      <Card padding="none">
        <SettingRow
          title={t('templates.toggle')}
          description={t('templates.toggleDescription')}
          toggle={{ checked: draft.templates.load, onChange: (load) => update((d) => ({ ...d, templates: { load } })) }}
        />
      </Card>
      <InlineNotice kind="info">{t('templates.note')}</InlineNotice>
    </div>
  )
}
