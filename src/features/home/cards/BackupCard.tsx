import { memo, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { Button, Card, CardHeader, CardTitle, Figures, InlineNotice, Numeral, Skeleton, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { HardDrive, ICON_SIZES, ICON_STROKE, Usb } from '@/design/icons'
import { rise, useMotionVariants } from '@/design/motion'
import type { Settings } from '@/domain/settings'
import type { BackupLogEntry } from '@/domain/types'
import { formatIsoTime, formatYmd, todayYmd } from '@/lib/dates'

import { backupAge, backupStatusKind } from '../dashboard'
import type { Loadable } from '../useDashboardData'

export interface BackupCardProps {
  last: Loadable<BackupLogEntry | null>
  nowIso: string
  time: Settings['time']
  language: string
  backingUp: boolean
  onBackup: () => void
  showReminder: boolean
  onReminderDone: () => void
  onReminderLater: () => void
  className?: string
  style?: CSSProperties
}

/** Last backup, its age as a status, "Back up now", and the USB-C copy reminder when it is due. */
export const BackupCard = memo(function BackupCard({
  last,
  nowIso,
  time,
  language,
  backingUp,
  onBackup,
  showReminder,
  onReminderDone,
  onReminderLater,
  className,
  style,
}: BackupCardProps) {
  const { t } = useTranslation('home')
  const reminderVariants = useMotionVariants(rise)
  const entry = last.state === 'ready' ? last.data : null
  const age = backupAge(entry?.at, nowIso)
  const kind = backupStatusKind(age)
  const chipLabel = age.kind === 'never' ? t('backup.statusNever') : age.kind === 'due' ? t('backup.statusDue') : t('backup.statusOk')
  const offset = time.display === 'zone' ? time.zoneOffsetMinutes : 0

  return (
    <Card as="section" aria-labelledby="home-backup-title" data-testid="home-backup" style={style} className={cn('flex flex-col gap-3', className)}>
      <CardHeader
        trailing={
          last.state === 'ready' ? (
            <StatusChip data-testid="home-backup-status" kind={kind} tone={kind === 'overdue' ? 'solid' : 'tint'} label={chipLabel} />
          ) : null
        }
      >
        <CardTitle id="home-backup-title" as="h2">
          {t('backup.title')}
        </CardTitle>
      </CardHeader>

      {last.state === 'loading' ? (
        <div className="flex flex-col gap-2" aria-hidden>
          <Skeleton width={96} height={20} />
          <Skeleton width={200} height={24} />
        </div>
      ) : last.state === 'error' ? (
        <InlineNotice kind="error">{t('backup.loadError')}</InlineNotice>
      ) : entry ? (
        <div>
          <p className="text-label font-strong text-text-muted">{t('backup.last')}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-3" data-testid="home-backup-last">
            <Figures text={formatYmd(todayYmd(offset, entry.at), language)} className="text-body text-text" />
            <Numeral
              value={formatIsoTime(entry.at, {
                use24h: time.use24h,
                display: time.display,
                zoneOffsetMinutes: time.zoneOffsetMinutes,
              })}
            />
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <HardDrive aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="mt-0.5 shrink-0 text-text-muted" />
          <p className="text-body text-text-muted">{t('backup.neverBody')}</p>
        </div>
      )}

      <AnimatePresence initial={false}>
        {showReminder ? (
          <motion.div key="reminder" variants={reminderVariants} initial="initial" animate="animate" exit="exit">
            <InlineNotice
              kind="info"
              title={t('backup.reminderTitle')}
              data-testid="home-backup-reminder"
              action={
                <span className="flex flex-wrap gap-2">
                  <Button variant="ghost" onClick={onReminderLater}>
                    {t('backup.reminderLater')}
                  </Button>
                  <Button variant="tonal" leadingIcon={Usb} onClick={onReminderDone}>
                    {t('backup.reminderDone')}
                  </Button>
                </span>
              }
            >
              {t('backup.reminderBody')}
            </InlineNotice>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="flex">
        <Button variant="tonal" leadingIcon={HardDrive} loading={backingUp} onClick={onBackup} className="w-full medium:w-auto" data-testid="home-backup-now">
          {t('backup.backUpNow')}
        </Button>
      </div>
    </Card>
  )
})
