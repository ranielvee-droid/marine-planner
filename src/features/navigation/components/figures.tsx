import { Fragment, type HTMLAttributes, type ReactNode } from 'react'

import { cn } from '@/design/cn'

/**
 * The mono rule for navigation results (DESIGN.md, mono rule): figures are one mono token (a whole
 * "21 Jun 2026 08:30:00 UTC", a "4.1 nm", a "36° 20.0′ N"), the words beside them ("Toward", "Low",
 * "Nil") stay in the UI face. `Figures` from the kit splits at every digit run, which would set "Jun" in
 * the UI face inside a date; these keep a figure whole.
 */

/** The qualifier words of a result, sentence case (craft rule C8). English: the translations leave these words in English. */
const WORDS = /((?:^|\s)(?:Toward|Away|High|Low|Nil|toward|away|high|low|nil)(?=\s|$))/

/** "4.1 nm Toward" as a mono "4.1 nm" and a UI-face "Toward"; "36° 20.0′ N  015° 30.0′ W" all mono. */
export function FigureText({ text, figureClassName = 'text-numeral-fg', ...rest }: { text: string; figureClassName?: string } & Omit<HTMLAttributes<HTMLSpanElement>, 'children'>) {
  const parts = text.split(WORDS).filter((part) => part !== '')
  return (
    <span {...rest}>
      {parts.map((part, index) =>
        WORDS.test(part) ? (
          <span key={index} className="font-ui whitespace-pre">
            {part}
          </span>
        ) : (
          <span key={index} className={cn('numerals whitespace-nowrap', figureClassName)}>
            {part}
          </span>
        ),
      )}
    </span>
  )
}

/**
 * A translated sentence with figures in it ("Sun at {{time}}"): each figure, found in the sentence, is set
 * as one mono token; the words stay in the UI face.
 */
export function FigureIn({ text, figure }: { text: string; figure: string | readonly string[] }) {
  const figures = (typeof figure === 'string' ? [figure] : figure).filter((f) => f !== '')
  const out: ReactNode[] = []
  let rest = text
  for (;;) {
    let at = -1
    let found = ''
    for (const f of figures) {
      const i = rest.indexOf(f)
      if (i >= 0 && (at < 0 || i < at)) {
        at = i
        found = f
      }
    }
    if (at < 0) break
    if (at > 0) out.push(<Fragment key={out.length}>{rest.slice(0, at)}</Fragment>)
    out.push(
      <span key={out.length} className="numerals whitespace-nowrap">
        {found}
      </span>,
    )
    rest = rest.slice(at + found.length)
  }
  if (rest) out.push(<Fragment key={out.length}>{rest}</Fragment>)
  return <>{out}</>
}
