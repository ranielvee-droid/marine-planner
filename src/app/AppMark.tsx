import { cn } from '@/design/cn'

/**
 * The app mark (a compass rose ring) drawn with token colours only: the ring and points in
 * `accent`, the south half of the needle in `text-muted`. Decorative unless `label` is given.
 */
export function AppMark({ size = 64, label, className }: { size?: number; label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('text-accent', className)}
      fill="none"
    >
      <circle cx="50" cy="50" r="30" stroke="currentColor" strokeWidth="6" />
      <path d="M50 5v8M50 87v8M5 50h8M87 50h8" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
      <path d="M50 26 57 50H43Z" fill="currentColor" />
      <path d="M50 74 57 50H43Z" className="fill-text-muted" />
    </svg>
  )
}
