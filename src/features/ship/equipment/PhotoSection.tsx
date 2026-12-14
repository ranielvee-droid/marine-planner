import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ImageViewer, ScanSlot, Sheet } from '@/design/components'
import { cn } from '@/design/cn'
import { Camera, ICON_SIZES, ICON_STROKE, Image as ImageIcon } from '@/design/icons'

import type { PhotoApi } from './usePhoto'

export interface PhotoSectionProps {
  /** The item ("Liferaft, Boat deck, port"), for the alt text and the viewer title. */
  label: string
  api: PhotoApi
  className?: string
}

/**
 * The item's photo: one slot (take a photo or pick an image), the full-screen viewer, Replace and Remove.
 * Night: the slot keeps the image behind "Show image" and the viewer draws it red-only (kit rules).
 */
export function PhotoSection({ label, api, className }: PhotoSectionProps) {
  const { t } = useTranslation('ship-equipment')
  const [sourceOpen, setSourceOpen] = useState(false)
  const [viewerOpen, setViewerOpen] = useState(false)
  const state = api.loading || api.busy ? 'busy' : api.error && !api.attachment ? 'error' : api.attachment ? 'filled' : 'empty'
  const alt = t('photo.alt', { label })
  return (
    <div className={cn('flex flex-col gap-2', className)} data-testid="equipment-photo" data-filled={api.attachment ? 'true' : 'false'}>
      <ScanSlot
        slot="front"
        state={state}
        label={t('photo.slot')}
        thumbnailSrc={api.url ?? undefined}
        thumbnailAlt={alt}
        error={api.error ?? undefined}
        onAdd={() => setSourceOpen(true)}
        onRetry={() => setSourceOpen(true)}
        onView={api.url ? () => setViewerOpen(true) : undefined}
        onReplace={() => setSourceOpen(true)}
        onRemove={() => void api.remove()}
      />
      <Sheet open={sourceOpen} onClose={() => setSourceOpen(false)} title={t('photo.addTitle')}>
        <div className="-mx-2 flex flex-col gap-1 pb-2">
          {(
            [
              ['camera', Camera, t('photo.takePhoto'), t('photo.takePhotoHint')],
              ['image', ImageIcon, t('photo.chooseImage'), t('photo.chooseImageHint')],
            ] as const
          ).map(([source, Icon, title, hint]) => (
            <button
              key={source}
              type="button"
              data-testid={`photo-source-${source}`}
              onClick={() => {
                setSourceOpen(false)
                void api.add(source)
              }}
              className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-button px-3 py-2 text-left text-text transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
            >
              <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block text-body-lg font-strong">{title}</span>
                <span className="block text-label text-text-muted">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      </Sheet>
      <ImageViewer
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        title={label}
        pages={api.url ? [{ id: 'photo', label: t('photo.slot'), src: api.url, alt, kind: 'image' }] : []}
      />
    </div>
  )
}
