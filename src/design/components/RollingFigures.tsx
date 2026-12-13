import { useState, type ReactNode } from 'react'

import { useRichMotion } from '../motionTier'

export interface RollingFiguresProps {
  /** The formatted figure ("041.5", "12", "99+"). */
  text: string
}

/** +1 when the new figure is larger (digits roll up), -1 when smaller (they roll down). */
function direction(from: string, to: string): 1 | -1 {
  const parse = (value: string): number => Number.parseFloat(value.replace(/[^\d.-]/g, ''))
  const a = parse(from)
  const b = parse(to)
  return Number.isFinite(a) && Number.isFinite(b) && b < a ? -1 : 1
}

/**
 * A figure whose digits roll, one by one, when it changes (rich tier; craft rules A19 "roll numbers,
 * don't swap"). Only the digits that changed move: each slides out of a clipped slot as its successor
 * slides in, up when the value grows and down when it falls, 240 ms, transform only. Tabular figures
 * keep every slot the same width. Signs, units and qualifiers change in place. The previous digit is
 * generated content, so text, names and live regions only ever hold the new value. Phones and the
 * first render: the plain text.
 */
export function RollingFigures({ text }: RollingFiguresProps) {
  const rich = useRichMotion()
  const [last, setLast] = useState(text)
  const [roll, setRoll] = useState<{ from: string; count: number } | null>(null)
  if (text !== last) {
    setLast(text)
    setRoll({ from: last, count: (roll?.count ?? 0) + 1 })
  }
  if (!rich || !roll) return <>{text}</>

  const chars = Array.from(text)
  const before = Array.from(roll.from)
  const shift = chars.length - before.length // align from the right: units digit over units digit
  const dir = direction(roll.from, text)
  const out: ReactNode[] = []
  let run = ''
  chars.forEach((char, index) => {
    const previous = before[index - shift] ?? ''
    if (char === previous || !/\d/.test(char)) {
      run += char
      return
    }
    if (run) out.push(run)
    run = ''
    out.push(
      <span key={`${roll.count}-${index}`} className="motion-digit">
        <span className={dir > 0 ? 'motion-digit-up' : 'motion-digit-down'} data-from={/\d/.test(previous) ? previous : ''}>
          {char}
        </span>
      </span>,
    )
  })
  if (run) out.push(run)
  return <>{out}</>
}
