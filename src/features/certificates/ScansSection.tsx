import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ScanSlot, Sheet, type ScanSlotState } from '@/design/components'
import { cn } from '@/design/cn'
import { Camera, ICON_SIZES, ICON_STROKE, Image as ImageIcon, type LucideIcon } from '@/design/icons'
import { CERTIFICATE_SCAN_KINDS, type CertificateScanKind } from '@/domain/types'

import type { CaptureSource } from './capture'
import { formatSize } from './model'
import { useScanViewer } from './useScanViewer'
import type { ScanState, ScansApi } from './useScans'

export interface ScansSectionProps {
  /** The document's label ("Passport"), for alt text and titles. */
  label: string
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
export function ScansSection({ label, api, readOnly = false, className }: ScansSectionProps) {
  const { t } = useTranslation('certificates')
  const [sourceFor, setSourceFor] = useState<CertificateScanKind | null>(null)
  const viewer = useScanViewer(label, api)

  const start = (kind: CertificateScanKind): void => {
    if (kind === 'pdf') void api.add('pdf', 'pdf')
    else setSourceFor(kind)
  }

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
              onAdd={() => start(kind)}
              onRetry={() => start(kind)}
              onView={att ? () => viewer.open(kind) : undefined}
              onReplace={readOnly ? undefined : () => start(kind)}
              onRemove={readOnly ? undefined : () => void api.remove(kind)}
              disabled={readOnly && !att}
            />
          </div>
        )
      })}
      </div>
      <Sheet open={sourceFor !== null} onClose={() => setSourceFor(null)} title={t('scans.addTitle', { side: sourceFor ? t(`scans.${sourceFor}`).toLowerCase() : '' })}>
        <div className="-mx-2 flex flex-col gap-1 pb-2">
          {(
            [
              ['camera', Camera, t('scans.takePhoto'), t('scans.takePhotoHint')],
              ['image', ImageIcon, t('scans.chooseImage'), t('scans.chooseImageHint')],
            ] as const
          ).map(([source, Icon, title, hint]) => (
            <SourceRow
              key={source}
              icon={Icon}
              title={title}
              hint={hint}
              testId={`scan-source-${source}`}
              onClick={() => {
                const kind = sourceFor
                setSourceFor(null)
                if (kind) void api.add(kind, source as CaptureSource)
              }}
            />
          ))}
        </div>
      </Sheet>
      {viewer.element}
    </div>
  )
}

function SourceRow({ icon: Icon, title, hint, testId, onClick }: { icon: LucideIcon; title: string; hint: string; testId: string; onClick: () => void }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-button px-3 py-2 text-left text-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
    >
      <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-body-lg font-strong">{title}</span>
        <span className="block text-label text-text-muted">{hint}</span>
      </span>
    </button>
  )
}
