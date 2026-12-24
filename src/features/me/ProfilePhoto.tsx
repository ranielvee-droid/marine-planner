import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, UserRound } from '@/design/icons'

import { type PhotoState, useAttachmentUrl } from './useAttachmentUrl'

export interface AvatarProps {
  attachmentId: string | null
  /** Circle diameter in dp. */
  size: 56 | 72 | 96
  /** The photo already read by the caller (so it is read once); by default the Avatar reads it. */
  photo?: PhotoState
  className?: string
}

/** The profile photo as a circle, or a person glyph while there is none. */
export function Avatar({ attachmentId, size, photo: given, className }: AvatarProps) {
  const { t } = useTranslation('me')
  const read = useAttachmentUrl(given ? null : attachmentId)
  const photo = given ?? read
  const box = size === 96 ? 'size-24' : size === 72 ? 'size-18' : 'size-14'

  if (photo.state === 'ready') {
    return (
      <span className={cn('block shrink-0 overflow-hidden rounded-full border border-border', box, className)} data-testid="me-photo">
        <img src={photo.url} alt={t('photo.alt')} draggable={false} className="block size-full object-cover" />
      </span>
    )
  }

  return (
    <span
      aria-hidden
      className={cn('flex shrink-0 items-center justify-center rounded-full border border-border bg-bg-sunken text-text-faint', box, className)}
      data-testid="me-photo-placeholder"
    >
      <UserRound size={size === 96 ? ICON_SIZES.xl : ICON_SIZES.md} strokeWidth={ICON_STROKE} />
    </span>
  )
}
