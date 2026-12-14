import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { InspectResult } from '@/data/backup'
import { InlineNotice, KeyValue, StatusChip } from '@/design/components'
import { formatNumeral } from '@/lib/format'

import { integrityProblemKey } from './backupErrors'
import { formatDateTime, orderedCounts, type TimePrefs } from './backupModel'

export interface BackupPreviewProps {
  result: InspectResult
  fileName: string
  time: TimePrefs
  language: string
  /** Shown directly under the file-check placard (the "data will be replaced" warning). */
  warning?: ReactNode
}

/**
 * What a backup file holds, read without touching the database: the integrity verdict (icon +
 * words), when and by which version it was made, whose data it is, and a row count per table.
 */
export function BackupPreview({ result, fileName, time, language, warning }: BackupPreviewProps) {
  const { t } = useTranslation('backup')
  const { preview, integrity, encrypted } = result
  const counts = orderedCounts(preview?.counts ?? result.manifest?.counts ?? {})
  return (
    <div className="flex flex-col gap-4" data-testid="backup-preview">
      <div>
        {integrity.ok ? (
          <StatusChip kind="ok" label={t('restore.integrityOk')} data-testid="integrity-ok" />
        ) : (
          <StatusChip kind="overdue" tone="solid" label={t('restore.integrityBad')} data-testid="integrity-bad" />
        )}
      </div>
      {integrity.ok ? warning : null}
      {!integrity.ok ? (
        <InlineNotice kind="error" title={t('restore.integrityHelp')}>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {integrity.problems.map((problem) => (
              <li key={problem}>{t(integrityProblemKey(problem))}</li>
            ))}
          </ul>
        </InlineNotice>
      ) : null}
      {preview ? (
        <KeyValue
          layout="auto"
          // The sheet is already the right width: span it, so labels and values line up with the table below.
          width="full"
          rows={[
            { label: t('restore.file'), value: <span className="font-body text-caption break-all">{fileName}</span> },
            { label: t('restore.created'), value: formatDateTime(preview.createdAt, time, language), numeric: true },
            { label: t('restore.person'), value: preview.personName?.trim() || t('restore.none') },
            { label: t('restore.ships'), value: preview.ships.length > 0 ? preview.ships.join(', ') : t('restore.none') },
            { label: t('restore.appVersion'), value: preview.appVersion, numeric: true },
            { label: t('restore.schemaVersion'), value: String(preview.schemaVersion), numeric: true },
            ...(preview.deviceName ? [{ label: t('restore.device'), value: preview.deviceName }] : []),
            { label: t('restore.encrypted'), value: encrypted ? t('restore.encryptedYes') : t('restore.encryptedNo') },
          ]}
        />
      ) : null}
      {counts.length > 0 ? (
        <table className="w-full border-collapse text-body" data-testid="backup-counts">
          <caption className="pb-2 text-left text-label font-strong text-text">{t('restore.countsTitle')}</caption>
          <thead>
            <tr className="border-b border-divider">
              <th scope="col" className="h-10 pr-3 text-left text-label font-strong text-text-muted">
                {t('restore.countsTable')}
              </th>
              <th scope="col" className="h-10 pl-3 text-right text-label font-strong text-text-muted">
                {t('restore.countsRows')}
              </th>
            </tr>
          </thead>
          <tbody>
            {counts.map(([table, count]) => (
              <tr key={table} className="border-b border-divider last:border-b-0">
                <th scope="row" className="h-10 pr-3 text-left font-body text-text">
                  {t(`tables.${table}`, { defaultValue: table })}
                </th>
                <td className="h-10 pl-3 text-right font-numeral font-figure text-text tabular-nums">{formatNumeral(count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  )
}
