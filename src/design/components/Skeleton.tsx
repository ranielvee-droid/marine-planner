import type { CSSProperties, HTMLAttributes } from 'react'

import { cn } from '../cn'

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  /** CSS width (e.g. '60%', 240). Defaults to full width. */
  width?: CSSProperties['width']
  /** CSS height; defaults to a 16 px text line. Use 64 / 72 for list rows. */
  height?: CSSProperties['height']
}

/** Loading block in `divider` at the exact size of the final content; pulse is static under reduced motion. */
export function Skeleton({ width = '100%', height = 16, className, style, ...rest }: SkeletonProps) {
  return <div aria-hidden className={cn('skeleton-pulse rounded-skeleton bg-divider', className)} style={{ width, height, ...style }} {...rest} />
}

/** A stack of text-line skeletons (16 tall, 8 apart); the last line is shorter. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden className={cn('flex flex-col gap-2', className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} width={index === lines - 1 && lines > 1 ? '60%' : '100%'} />
      ))}
    </div>
  )
}
