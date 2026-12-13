import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Sheet } from '@/design/components'
import { Camera, ICON_SIZES, ICON_STROKE, Image as ImageIcon, type LucideIcon } from '@/design/icons'
import type { CertificateScanKind } from '@/domain/types'

import type { CaptureSource } from './capture'
import type { ScansApi } from './useScans'

/**
 * Starting a capture: the PDF slot opens the file picker at once; the front and back ask first
 * (camera or an image) in a small sheet. Returns `start(kind)` and the sheet to render.
 */
export function useScanCapture(api: Pick<ScansApi, 'add'>): { start: (kind: CertificateScanKind) => void; element: ReactNode } {
  const { t } = useTranslation('certificates')
  const [sourceFor, setSourceFor] = useState<CertificateScanKind | null>(null)
  const start = (kind: CertificateScanKind): void => {
    if (kind === 'pdf') void api.add('pdf', 'pdf')
    else setSourceFor(kind)
  }
  const element = (
    <Sheet open={sourceFor !== null} onClose={() => setSourceFor(null)} title={t('scans.addTitle', { side: sourceFor ? t(`scans.${sourceFor}`).toLowerCase() : '' })}>
      <div className="-mx-2 flex flex-col gap-1 pb-2">
        {(
          [
            ['camera', Camera, t('scans.takePhoto'), t('scans.takePhotoHint')],
            ['image', ImageIcon, t('scans.chooseImage'), t('scans.chooseImageHint')],
          ] as const
        ).map(([source, Icon, title, hint]) =>
          sourceRow({
            key: source,
            icon: Icon,
            title,
            hint,
            testId: `scan-source-${source}`,
            onClick: () => {
              const kind = sourceFor
              setSourceFor(null)
              if (kind) void api.add(kind, source as CaptureSource)
            },
          }),
        )}
      </div>
    </Sheet>
  )
  return { start, element }
}

function sourceRow({ key, icon: Icon, title, hint, testId, onClick }: { key: string; icon: LucideIcon; title: string; hint: string; testId: string; onClick: () => void }) {
  return (
    <button
      key={key}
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
