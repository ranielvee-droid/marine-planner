import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import type { Ship } from '@/domain/types'

/** `32,000`: grouped thousands in the reader's language (at most one decimal). */
function formatMeasure(value: number, language: string): string {
  try {
    return new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value)
  } catch {
    return new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(value)
  }
}

/**
 * The ship at a glance under its name: "Bulk carrier · 32,000 GRT · 9,000 kW". A data line, so the
 * figures are mono and the words stay in the UI face. Parts that are not set are left out; nothing
 * renders when none is set.
 */
export function ShipFactsLine({ ship, language }: { ship: Pick<Ship, 'shipType' | 'grt' | 'kw'>; language: string }) {
  const { t } = useTranslation('ship')
  const parts: { key: string; figure?: string; text: string }[] = []
  if (ship.shipType) parts.push({ key: 'type', text: ship.shipType })
  if (ship.grt !== null)
    parts.push({
      key: 'grt',
      figure: formatMeasure(ship.grt, language),
      text: t('particulars.grtUnit'),
    })
  if (ship.kw !== null)
    parts.push({
      key: 'kw',
      figure: formatMeasure(ship.kw, language),
      text: t('particulars.kwUnit'),
    })
  if (parts.length === 0) return null
  return (
    <p className="text-body text-text-muted" data-testid="ship-facts">
      {parts.map((part, index) => (
        <Fragment key={part.key}>
          {index > 0 ? <span> · </span> : null}
          {part.figure ? (
            <span className="whitespace-nowrap">
              <span className="numerals text-numeral-fg">{part.figure}</span> {part.text}
            </span>
          ) : (
            <span>{part.text}</span>
          )}
        </Fragment>
      ))}
    </p>
  )
}
