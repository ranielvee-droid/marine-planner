import { useTranslation } from 'react-i18next'

import { FactList, Figures } from '@/design/components'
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
 * The ship at a glance under its name: "Bulk carrier", "32,000 GRT", "9,000 kW" as separate facts
 * (no dot joiners, craft rule D2). Figures are mono and the units stay in the UI face; a figure keeps
 * its unit on one line. Parts that are not set are left out; nothing renders when none is set.
 */
export function ShipFactsLine({ ship, language }: { ship: Pick<Ship, 'shipType' | 'grt' | 'kw'>; language: string }) {
  const { t } = useTranslation('ship')
  return (
    <FactList
      size="body"
      data-testid="ship-facts"
      facts={[
        ship.shipType ? { id: 'type', value: ship.shipType } : null,
        ship.grt !== null ? { id: 'grt', value: <Figures text={`${formatMeasure(ship.grt, language)} ${t('particulars.grtUnit')}`} /> } : null,
        ship.kw !== null ? { id: 'kw', value: <Figures text={`${formatMeasure(ship.kw, language)} ${t('particulars.kwUnit')}`} /> } : null,
      ]}
    />
  )
}
