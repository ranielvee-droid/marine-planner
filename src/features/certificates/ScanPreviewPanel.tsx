import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, PillGroup } from '@/design/components'
import { cn } from '@/design/cn'
import { FileText, ICON_SIZES, ICON_STROKE, Image as ImageIcon, Maximize2, ScanLine } from '@/design/icons'
import { useThemeStore } from '@/design/theme'
import { CERTIFICATE_SCAN_KINDS, type CertificateScanKind } from '@/domain/types'

import { ScansSection } from './ScansSection'
import { useScanViewer } from './useScanViewer'
import type { ScansApi } from './useScans'

export interface ScanPreviewPanelProps {
  /** Null when no document is selected. */
  label: string | null
  api: ScansApi | null
  readOnly?: boolean
}

/**
 * The third panel (>= 1200 dp): a large preview of the selected document's scan beside the form,
 * so the officer can type while reading the document (owner's tablet request). The slots below it
 * add, replace and remove scans. In Night the image stays hidden until "Show image" (Night rule 3)
 * and is then drawn red-only.
 */
export function ScanPreviewPanel({ label, api, readOnly = false }: ScanPreviewPanelProps) {
  const { t } = useTranslation('certificates')
  if (!api || !label) {
    return (
      <div className="flex flex-col gap-3 p-4 medium:p-6" data-testid="cert-preview">
        <h2 className="text-title font-strong text-text">{t('scans.previewTitle')}</h2>
        <p className="text-body text-text-muted">{t('scans.previewChoose')}</p>
      </div>
    )
  }
  return <Preview label={label} api={api} readOnly={readOnly} />
}

function Preview({ label, api, readOnly }: { label: string; api: ScansApi; readOnly: boolean }) {
  const { t } = useTranslation('certificates')
  const night = useThemeStore((s) => s.resolved) === 'night'
  const [shownAtNight, setShownAtNight] = useState(false)
  const filled = CERTIFICATE_SCAN_KINDS.filter((k) => api.scans[k].attachment)
  const [chosen, setChosen] = useState<CertificateScanKind | null>(null)
  const kind = chosen && filled.includes(chosen) ? chosen : (filled[0] ?? null)
  const viewer = useScanViewer(label, api)
  const scan = kind ? api.scans[kind] : null

  return (
    <div className="flex flex-col gap-4 p-4 medium:p-6" data-testid="cert-preview">
      <div className="flex flex-col gap-1">
        <h2 className="text-title font-strong text-text">{t('scans.previewTitle')}</h2>
        <p className="text-body text-text-muted">{label}</p>
      </div>
      {filled.length === 0 ? (
        <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-card border border-dashed border-border-strong p-6 text-center">
          <ScanLine aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
          <p className="max-w-[36ch] text-body text-text-muted">{t('scans.previewEmpty')}</p>
        </div>
      ) : (
        <>
          {filled.length > 1 ? (
            <PillGroup<CertificateScanKind>
              label={t('scans.pages')}
              options={filled.map((k) => ({ value: k, label: t(`scans.${k}`) }))}
              value={kind ?? 'front'}
              onChange={setChosen}
              testId="cert-preview-pages"
            />
          ) : null}
          <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-card border border-border bg-bg-sunken" data-testid="cert-preview-image">
            {scan?.url ? (
              night && !shownAtNight ? (
                <button
                  type="button"
                  onClick={() => setShownAtNight(true)}
                  className="flex min-h-12 cursor-pointer flex-col items-center gap-1 rounded-button px-4 py-2 text-text hover:bg-state-hover active:bg-state-pressed"
                >
                  <span className="inline-flex items-center gap-2 text-body font-strong">
                    <ImageIcon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
                    {t('scans.showImage')}
                  </span>
                  <span className="text-label text-text-muted">{t('scans.nightHidden')}</span>
                </button>
              ) : (
                <button type="button" onClick={() => kind && viewer.open(kind)} className="block w-full cursor-zoom-in" aria-label={t('scans.fullScreen')}>
                  <span className={cn('block', night && 'night-media isolate')}>
                    <img src={scan.url} alt={t('scans.alt', { label, side: kind ? t(`scans.${kind}`) : '' })} draggable={false} className={cn('block max-h-[60vh] w-full object-contain', night && 'bg-bg')} />
                  </span>
                </button>
              )
            ) : scan?.attachment ? (
              <span className="flex flex-col items-center gap-2 p-6 text-center">
                <FileText aria-hidden size={ICON_SIZES.xl} strokeWidth={ICON_STROKE} className="text-text-faint" />
                <span className="text-body break-all text-text">{scan.attachment.fileName}</span>
              </span>
            ) : null}
          </div>
          <div>
            <Button variant="secondary" leadingIcon={Maximize2} onClick={() => kind && viewer.open(kind)} data-testid="cert-preview-full">
              {t('scans.fullScreen')}
            </Button>
          </div>
        </>
      )}
      <ScansSection label={label} api={api} readOnly={readOnly} />
      {viewer.element}
    </div>
  )
}
