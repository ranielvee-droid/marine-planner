import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, Image as ImageIcon, UserRound } from '@/design/icons'
import { useThemeStore } from '@/design/theme'

import { type PhotoState, useAttachmentUrl } from './useAttachmentUrl'

export interface AvatarProps {
  attachmentId: string | null
  /** Circle diameter in dp. */
  size: 56 | 96
  /** Offer "Show image" in Night (profile screen); the hub shows only the placeholder in Night. */
  revealInNight?: boolean
  /** The photo already read by the caller (so it is read once); by default the Avatar reads it. */
  photo?: PhotoState
  className?: string
}

/**
 * The profile photo as a circle. In Night it stays hidden behind "Show image" (Night rule 3) and,
 * once shown, is drawn through `.night-media` (red only).
 */
export function Avatar({ attachmentId, size, revealInNight = false, photo: given, className }: AvatarProps) {
  const { t } = useTranslation('me')
  const night = useThemeStore((s) => s.resolved) === 'night'
  const [shownAtNight, setShownAtNight] = useState(false)
  const read = useAttachmentUrl(given ? null : attachmentId)
  const photo = given ?? read
  const box = size === 96 ? 'size-24' : 'size-14'
  const hidden = night && !shownAtNight

  if (photo.state === 'ready' && hidden && revealInNight) {
    return (
      <button
        type="button"
        onClick={() => setShownAtNight(true)}
        className={cn(
          'flex shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-full border border-border-strong bg-bg-sunken px-2 text-center text-label font-strong text-text hover:bg-state-hover active:bg-state-pressed',
          box,
          className,
        )}
        data-testid="me-photo-show"
      >
        <ImageIcon aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} />
        {t('photo.show')}
      </button>
    )
  }

  if (photo.state === 'ready' && !hidden) {
    return (
      <span className={cn('block shrink-0 overflow-hidden rounded-full border border-border', box, night && 'night-media isolate', className)} data-testid="me-photo">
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
