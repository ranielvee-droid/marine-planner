import { useTranslation } from 'react-i18next'

import { Segmented, Toggle } from '@/design/components'
import { Download, HardDrive, Usb } from '@/design/icons'

import { REMINDER_DAY_CHOICES, type ReminderDays } from '../model'
import { FactRow, StepHeader } from '../parts'
import type { StepProps } from '../stepProps'

export function BackupStep({ draft, update, headingId }: StepProps) {
  const { t } = useTranslation('onboarding')
  const backup = draft.backup
  const set = (patch: Partial<typeof backup>): void => update((d) => ({ ...d, backup: { ...d.backup, ...patch } }))
  return (
    <div className="flex flex-col gap-6">
      <StepHeader id={headingId} title={t('backup.title')} intro={t('backup.intro')} />
      <ul className="m-0 flex list-none flex-col p-0">
        <FactRow icon={HardDrive} title={t('backup.autoTitle')} body={t('backup.auto')} />
        <FactRow icon={Download} title={t('backup.manualTitle')} body={t('backup.manual')} />
        <FactRow icon={Usb} title={t('backup.usbTitle')} body={t('backup.usb')} />
      </ul>
      <div className="rounded-card border border-border bg-surface p-1 shadow-(--shadow-1)">
        <Toggle label={t('backup.autoToggle')} description={t('backup.autoToggleDescription')} checked={backup.autoDaily} onChange={(autoDaily) => set({ autoDaily })} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-label font-strong text-text-muted">{t('backup.reminder')}</span>
        <Segmented<`${ReminderDays}`>
          label={t('backup.reminder')}
          fullWidth
          value={`${backup.reminderDays}`}
          onChange={(value) => set({ reminderDays: Number(value) as ReminderDays })}
          options={REMINDER_DAY_CHOICES.map((days) => ({ value: `${days}` as const, label: t('backup.reminderDays', { count: days }) }))}
          className="max-w-120"
        />
      </div>
    </div>
  )
}
