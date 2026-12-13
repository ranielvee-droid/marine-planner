import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { reportError } from '@/data/platform/errorReporting'
import { safeExportFileName, shareExportFile } from '@/data/platform/files'
import { haptics } from '@/data/platform/haptics'
import { Button, ImageViewer, toast, type ViewerPage } from '@/design/components'
import { Share2 } from '@/design/icons'
import { CERTIFICATE_SCAN_KINDS, type CertificateScanKind } from '@/domain/types'

import { formatSize } from './model'
import type { ScansApi } from './useScans'

/**
 * The full-screen viewer over a record's scans, with "Open" (share / download) for the PDF. The shared
 * copy is named from the preset type (`shareLabel`, "Passport" or "Custom document"), never from the
 * officer's own text or the original file name, so nothing personal travels in the name.
 */
export function useScanViewer(label: string, shareLabel: string, api: ScansApi): { open: (kind: CertificateScanKind) => void; element: ReactNode } {
  const { t } = useTranslation('certificates')
  const [state, setState] = useState<{ open: boolean; index: number }>({ open: false, index: 0 })
  const pages: (ViewerPage & { scanKind: CertificateScanKind })[] = CERTIFICATE_SCAN_KINDS.filter((k) => api.scans[k].attachment).map((kind) => {
    const scan = api.scans[kind]
    const side = t(`scans.${kind}`)
    const isPdf = !scan.url
    return {
      id: kind,
      scanKind: kind,
      label: side,
      src: scan.url ?? undefined,
      alt: t('scans.alt', { label, side }),
      ...(isPdf ? { fileName: scan.attachment?.fileName, meta: formatSize(scan.attachment?.sizeBytes ?? null, (k, o) => t(k, o ?? {})) } : {}),
    }
  })
  const viewerPages: ViewerPage[] = pages.map(({ scanKind, ...p }) => ({ ...p, kind: api.scans[scanKind].url ? 'image' : 'pdf' }))

  const openPdf = async (): Promise<void> => {
    try {
      const found = await api.read('pdf')
      if (!found) throw new Error('PDF scan missing')
      const name = safeExportFileName(`${shareLabel} ${t('scans.pdf')}.pdf`)
      await shareExportFile(name, found.bytes, found.attachment.mime || 'application/pdf', { title: shareLabel, dialogTitle: shareLabel })
    } catch (err) {
      reportError(err, { source: 'certificates.openPdf' })
      void haptics.error()
      toast({ message: t('scans.openFailed'), kind: 'error' })
    }
  }

  const element = (
    <ImageViewer
      open={state.open}
      onClose={() => setState((s) => ({ ...s, open: false }))}
      title={label}
      pages={viewerPages}
      initialIndex={state.index}
      pdfAction={
        <Button variant="tonal" leadingIcon={Share2} onClick={() => void openPdf()} data-testid="scan-open-pdf">
          {t('scans.openPdf')}
        </Button>
      }
    />
  )
  return {
    open: (kind) => setState({ open: true, index: Math.max(0, pages.findIndex((p) => p.scanKind === kind)) }),
    element,
  }
}

