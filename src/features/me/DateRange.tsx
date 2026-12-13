import { Numeral } from '@/design/components'

/** `29 Oct 2026 to now`: dates in the numeral face, the joining word in the UI face. */
export function DateRange({ from, to, joiner }: { from: string; to: string; joiner: string }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <Numeral value={from} />
      <span>{joiner}</span>
      <Numeral value={to} />
    </span>
  )
}
