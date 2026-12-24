import { cn } from '@/design/cn'

/**
 * The app mark: a white compass rose on a blue rounded tile, token colours only. Decorative unless
 * `label` is given.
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
      className={cn('shrink-0 text-on-accent', className)}
      fill="none"
    >
      <rect width="100" height="100" rx="30" className="fill-accent" />
      <circle cx="50" cy="50" r="25" stroke="currentColor" strokeWidth="5" />
      <path d="M50 14v7M50 79v7M14 50h7M79 50h7" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      <path d="M50 31 56.500 50H43.500Z" fill="currentColor" />
      <path d="M50 69 56.500 50H43.500Z" fill="currentColor" fillOpacity="0.55" />
    </svg>
  )
}
