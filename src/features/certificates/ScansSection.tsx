import { useTranslation } from 'react-i18next'

import { ScanSlot, type ScanSlotState } from '@/design/components'
import { cn } from '@/design/cn'
import { CERTIFICATE_SCAN_KINDS } from '@/domain/types'

import { formatSize } from './model'
import { useScanCapture } from './useScanCapture'
import { useScanViewer } from './useScanViewer'
import type { ScanState, ScansApi } from './useScans'

export interface ScansSectionProps {
  /** The document's label ("Passport"), for alt text and titles. */
  label: string
  /** The preset label for shared file names (never the officer's own text). */
  shareLabel: string
  api: ScansApi
  /** Older versions: view only. */
  readOnly?: boolean
  /** Two columns on wide panels, one on phones. */
  className?: string
}

function slotState(scan: ScanState): ScanSlotState {
  if (scan.busy) return 'busy'
  if (scan.error && !scan.attachment) return 'error'
  return scan.attachment ? 'filled' : 'empty'
}

/** Front, back and PDF slots with capture (camera or file), the full-screen viewer and "Open" for a PDF. */
export function ScansSection({ label, shareLabel, api, readOnly = false, className }: ScansSectionProps) {
  const { t } = useTranslation('certificates')
  const capture = useScanCapture(api)
  const viewer = useScanViewer(label, shareLabel, api)

  const kinds = readOnly ? CERTIFICATE_SCAN_KINDS.filter((k) => api.scans[k].attachment) : CERTIFICATE_SCAN_KINDS
  return (
    <div className={cn('@container', className)} data-testid="cert-scans">
      <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3">
        {kinds.map((kind) => {
          const scan = api.scans[kind]
          const att = scan.attachment
          const side = t(`scans.${kind}`)
          return (
            <div key={kind} data-testid={`cert-scan-${kind}`} data-filled={att ? 'true' : 'false'}>
              <ScanSlot
                slot={kind}
                state={api.loading ? 'busy' : slotState(scan)}
                label={side}
                thumbnailSrc={scan.url ?? undefined}
                thumbnailAlt={t('scans.alt', { label, side })}
                fileName={att && !scan.url ? att.fileName : undefined}
                meta={att && !scan.url ? formatSize(att.sizeBytes, (k, o) => t(k, o ?? {})) : undefined}
                error={scan.error ?? undefined}
                onAdd={() => capture.start(kind)}
                onRetry={() => capture.start(kind)}
                onView={att ? () => viewer.open(kind) : undefined}
                onReplace={readOnly ? undefined : () => capture.start(kind)}
                onRemove={readOnly ? undefined : () => void api.remove(kind)}
                disabled={readOnly && !att}
              />
            </div>
          )
        })}
      </div>
      {capture.element}
      {viewer.element}
    </div>
  )
}
