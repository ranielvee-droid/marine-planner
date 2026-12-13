import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { useAutosave } from '@/data/autosave'
import { Button, Card, CardTitle, InlineNotice, Segmented, SettingRow } from '@/design/components'
import { RotateCcw } from '@/design/icons'

import { KEEP_CHOICES, REMINDER_CHOICES, reminderChoice, reminderDaysFromChoice } from './backupModel'

interface BackupPrefs {
  autoDaily: boolean
  keep: number
  reminderDays: number
}

export interface BackupSettingsCardProps {
  /** Autosave debounce (tests pass 0). */
  delay?: number
  onKeepChange?: (keep: number) => void
}

/**
 * Automatic backup, how many files to keep, and the copy reminder. Only these three fields are
 * patched, so the scheduler's `lastAutoAt` / `lastReminderAt` are never overwritten. The controls
 * are the state (as in Settings): only a failed save is shown, with Retry.
 */
export function BackupSettingsCard({ delay = 0, onKeepChange }: BackupSettingsCardProps) {
  const { t } = useTranslation('backup')
  const { settings, patchSetting } = useSettings()
  const [prefs, setPrefs] = useState<BackupPrefs>({
    autoDaily: settings.backup.autoDaily,
    keep: settings.backup.keep,
    reminderDays: settings.backup.reminderDays,
  })
  const save = useCallback(
    async (value: BackupPrefs) => {
      await patchSetting('backup', value)
    },
    [patchSetting],
  )
  const autosave = useAutosave({ value: prefs, save, delay })

  const keepOptions = KEEP_CHOICES.map((n) => ({ value: `${n}` as const, label: `${n}` }))
  const reminderOptions = [
    ...REMINDER_CHOICES.map((n) => ({ value: `${n}` as string, label: t('settings.reminderDays', { count: n }) })),
    { value: 'off', label: t('settings.reminderOff') },
  ]
  const keepValue = KEEP_CHOICES.some((n) => n === prefs.keep) ? `${prefs.keep}` : ''

  return (
    <Card as="section" padding="none" aria-labelledby="backup-settings-title" data-testid="backup-settings">
      <div className="flex flex-col gap-3 px-4 pt-4 pb-3 medium:px-5 medium:pt-5">
        <CardTitle as="h2" id="backup-settings-title">
          {t('settings.title')}
        </CardTitle>
        {autosave.status === 'error' ? (
          <InlineNotice
            kind="error"
            action={
              <Button variant="ghost" leadingIcon={RotateCcw} onClick={() => void autosave.retry()}>
                {t('retry')}
              </Button>
            }
          >
            {t('settings.saveError')}
          </InlineNotice>
        ) : null}
      </div>
      <SettingRow
        title={t('settings.autoDaily')}
        description={t('settings.autoDailyDescription')}
        toggle={{ checked: prefs.autoDaily, onChange: (checked) => setPrefs((p) => ({ ...p, autoDaily: checked })) }}
        data-testid="backup-auto-daily"
      />
      <div className="flex flex-col gap-5 border-t border-divider px-4 py-4 medium:px-5 medium:pb-5">
        {/* Automatic backups have no password to use: say so plainly (docs/privacy.md). Undated advice: caution, never amber. */}
        <InlineNotice kind="caution" compact title={t('settings.autoPlainTitle')} data-testid="backup-auto-plain">
          {t('settings.autoPlainBody')}
        </InlineNotice>
        <div className="flex flex-col gap-2">
          <p className="text-label font-strong text-text-muted">{t('settings.keep')}</p>
          <Segmented
            label={t('settings.keep')}
            options={keepOptions}
            value={keepValue}
            onChange={(value) => {
              const keep = Number(value)
              setPrefs((p) => ({ ...p, keep }))
              onKeepChange?.(keep)
            }}
            fullWidth
          />
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-label font-strong text-text-muted">{t('settings.reminder')}</p>
          <Segmented
            label={t('settings.reminder')}
            options={reminderOptions}
            value={reminderChoice(prefs.reminderDays)}
            onChange={(value) => setPrefs((p) => ({ ...p, reminderDays: reminderDaysFromChoice(value) }))}
            fullWidth
          />
          <p className="text-label font-body text-text-muted">{t('settings.reminderHint')}</p>
        </div>
      </div>
    </Card>
  )
}
