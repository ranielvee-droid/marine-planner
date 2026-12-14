import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useDb, useRepos } from '@/app/providers'
import { Card, CardDescription, CardHeader, CardTitle } from '@/design/components'
import type { Ship } from '@/domain/types'
import type { ShipPatch } from '@/data/repositories'

import { AutosaveField } from './AutosaveField'
import { readCallSign, readImo, readMeasure, readMmsi, readName, readOptionalText, showMeasure } from './shipForm'

const showText = (value: string | null): string => value ?? ''

export interface ShipParticularsCardProps {
  ship: Ship
  onSaved: (ship: Ship) => void
  /** Autosave debounce (tests pass 0). */
  delay?: number
}

/** Name, IMO, call sign, MMSI, flag, type, GRT and main engine kW; every field saves itself. */
export function ShipParticularsCard({ ship, onSaved, delay }: ShipParticularsCardProps) {
  const { t } = useTranslation('ship')
  const db = useDb()
  const { ships } = useRepos()

  const saveField = useCallback(
    async (patch: ShipPatch): Promise<void> => {
      onSaved(await ships.update(db, ship.id, patch))
    },
    [db, ships, ship.id, onSaved],
  )

  const common = {
    delay,
    formatError: (key: string) => t(`errors.${key}`),
    source: 'ship.particulars',
  }

  return (
    <Card as="section" aria-labelledby="ship-particulars-title" className="@container/card" data-testid="ship-particulars">
      <CardHeader>
        <CardTitle id="ship-particulars-title" as="h2">
          {t('particulars.title')}
        </CardTitle>
        <CardDescription>{t('particulars.description')}</CardDescription>
      </CardHeader>
      <div className="mt-4 grid grid-cols-1 gap-4 @min-[34rem]/card:grid-cols-2">
        <AutosaveField
          {...common}
          label={t('particulars.name')}
          required
          autoComplete="off"
          initial={ship.name}
          parse={readName}
          save={(name) => saveField({ name })}
          data-testid="ship-field-name"
        />
        <AutosaveField
          {...common}
          label={t('particulars.imo')}
          hint={t('particulars.imoHint')}
          numeric
          inputMode="numeric"
          autoComplete="off"
          initial={ship.imo ?? ''}
          parse={readImo}
          display={showText}
          save={(imo) => saveField({ imo })}
          data-testid="ship-field-imo"
        />
        <AutosaveField
          {...common}
          label={t('particulars.callSign')}
          autoCapitalize="characters"
          autoComplete="off"
          initial={ship.callSign ?? ''}
          parse={readCallSign}
          display={showText}
          save={(callSign) => saveField({ callSign })}
          data-testid="ship-field-callSign"
        />
        <AutosaveField
          {...common}
          label={t('particulars.mmsi')}
          hint={t('particulars.mmsiHint')}
          numeric
          inputMode="numeric"
          autoComplete="off"
          initial={ship.mmsi ?? ''}
          parse={readMmsi}
          display={showText}
          save={(mmsi) => saveField({ mmsi })}
          data-testid="ship-field-mmsi"
        />
        <AutosaveField
          {...common}
          label={t('particulars.flag')}
          autoComplete="off"
          initial={ship.flag ?? ''}
          parse={readOptionalText(100)}
          save={(flag) => saveField({ flag })}
          data-testid="ship-field-flag"
        />
        <AutosaveField
          {...common}
          label={t('particulars.type')}
          placeholder={t('particulars.typePlaceholder')}
          autoComplete="off"
          initial={ship.shipType ?? ''}
          parse={readOptionalText(100)}
          save={(shipType) => saveField({ shipType })}
          data-testid="ship-field-type"
        />
        <AutosaveField
          {...common}
          label={t('particulars.grt')}
          hint={t('particulars.grtHint')}
          numeric
          inputMode="decimal"
          spellCheck={false}
          autoComplete="off"
          initial={showMeasure(ship.grt)}
          parse={readMeasure}
          display={showMeasure}
          save={(grt) => saveField({ grt })}
          data-testid="ship-field-grt"
        />
        <AutosaveField
          {...common}
          label={t('particulars.kw')}
          hint={t('particulars.kwHint')}
          numeric
          inputMode="decimal"
          spellCheck={false}
          suffix={t('particulars.kwUnit')}
          enterKeyHint="done"
          autoComplete="off"
          initial={showMeasure(ship.kw)}
          parse={readMeasure}
          display={showMeasure}
          save={(kw) => saveField({ kw })}
          data-testid="ship-field-kw"
        />
      </div>
    </Card>
  )
}
