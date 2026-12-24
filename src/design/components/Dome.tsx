import { cn } from '../cn'

/**
 * The dome that rises from the top edge of the phone's bottom bar and of its bottom sheets: 128 x 26,
 * tangent to the edge at both ends, in the colour of the surface below it. Decorative.
 */
export function Dome({ className }: { className?: string }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 128 27" className={cn('pointer-events-none absolute -top-[26px] left-1/2 h-[27px] w-32 -translate-x-1/2 text-surface', className)}>
      <path d="M0 27V26C30 26 34 0 64 0s34 26 64 26v1Z" fill="currentColor" />
    </svg>
  )
}
