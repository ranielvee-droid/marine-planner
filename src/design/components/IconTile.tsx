import type { HTMLAttributes } from 'react'

import { cn } from '../cn'
import { ICON_SIZES, ICON_STROKE, type LucideIcon } from '../icons'
import { TILE_TONE, type TileTone } from './tileTone'

export interface IconTileProps extends HTMLAttributes<HTMLSpanElement> {
  icon: LucideIcon
  /** Gradient tones mark destinations (menus, hubs); `soft` is the pale tile of an ordinary row. */
  tone?: TileTone
  /** sm 40, md 48, lg 56 dp. */
  size?: 'sm' | 'md' | 'lg'
}

const SIZE = { sm: 'size-10 rounded-[14px]', md: 'size-12 rounded-tile', lg: 'size-14 rounded-[18px]' } as const

/** A rounded tile holding one glyph. Decorative: the row or card beside it carries the name. */
export function IconTile({ icon: Icon, tone = 'soft', size = 'sm', className, ...rest }: IconTileProps) {
  return (
    <span aria-hidden className={cn('inline-flex shrink-0 items-center justify-center', SIZE[size], TILE_TONE[tone], className)} {...rest}>
      <Icon size={size === 'lg' ? ICON_SIZES.lg : ICON_SIZES.md} strokeWidth={ICON_STROKE} />
    </span>
  )
}
