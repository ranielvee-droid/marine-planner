import { Fragment, type HTMLAttributes } from 'react'

import { keepTogether, splitFigures } from './figureRuns'

export interface FiguresProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** A short readout sentence ("17 of 25", "68 %", "Day 41 of 180"). */
  text: string
}

/**
 * The mono rule in one place (DESIGN.md Typography, mono rule): only the figures of a readout sentence
 * take the numeral face (`numerals`); the words around them ("of", "%", "days") stay in the UI face.
 * Use it for ProgressBar value text, counters and list-row data lines built from translated strings.
 * A number keeps its unit, and a date its parts, on one line (no-break spaces, `keepTogether`).
 */
export function Figures({ text, className, ...rest }: FiguresProps) {
  const parts = splitFigures(keepTogether(text))
  return (
    <span className={className} {...rest}>
      {parts.map((part, index) =>
        part === '' ? null : index % 2 === 1 ? (
          <span key={index} className="numerals">
            {part}
          </span>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </span>
  )
}
